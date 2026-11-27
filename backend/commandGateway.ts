import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import { isInDrcBounds, resolveProvince } from '../src/utils/geoImportEngine.ts';
import { verifySicsToken, type SicsTokenPayload } from './sicsToken.ts';

export interface MobileWebhookEvent {
  id: string;
  reference: string;
  eventType: string;
  typeLabel: string;
  isSos: boolean;
  priority: 'Critique' | 'Élevée' | 'Normale';
  provinceCode: string;
  commune: string;
  location: string;
  reporter: string;
  gps: string;
  latitude: number;
  longitude: number;
  description: string;
  receivedAt: string;
  acknowledged: boolean;
  sourceOrigin: string;
}

export interface MobileCitizenRecord {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  provinceCode: string;
  commune: string;
  registeredAt: string;
  sourceOrigin: string;
}

export interface CommandGatewayStatus {
  webhookPath: string;
  apiKeyConfigured: boolean;
  originConfigured: boolean;
  sessionSecretConfigured: boolean;
  receivedCount: number;
  pendingCount: number;
  connectedStreams: number;
  registeredCitizensCount: number;
}

export interface RawBodyRequest extends Request {
  rawBody?: Buffer;
  operatorUser?: {
    uid: string;
    email?: string;
    emailVerified: boolean;
    sicsClaims?: SicsTokenPayload;
  };
}

const MAX_STORED_EVENTS = 100;
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const eventsStore: MobileWebhookEvent[] = [];
const registeredCitizensStore = new Map<string, MobileCitizenRecord>();
const streamSubscribers = new Set<Response>();
let citizensHydratedFromDb = false;

async function hydrateCitizensFromSupabase(): Promise<void> {
  if (citizensHydratedFromDb) return;
  const url = getSupabaseBaseUrl();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return;
  citizensHydratedFromDb = true;
  try {
    const res = await fetch(
      `${url}/rest/v1/pnc_mobile_citizens?select=*&order=created_at.desc&limit=500`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        signal: AbortSignal.timeout(4000),
      }
    );
    if (res.ok) {
      const rows = (await res.json()) as Array<Record<string, unknown>>;
      for (const r of rows) {
        const id = String(r.id);
        if (!registeredCitizensStore.has(id)) {
          registeredCitizensStore.set(id, {
            id,
            fullName: String(r.full_name ?? 'Citoyen'),
            phone: String(r.phone ?? ''),
            email: String(r.email ?? '') || undefined,
            provinceCode: String(r.province_code ?? 'CD10'),
            commune: String(r.commune ?? ''),
            registeredAt: String(r.registered_at ?? r.created_at ?? new Date().toISOString()),
            sourceOrigin: String(r.source_origin ?? 'app_citoyen'),
          });
        }
      }
    }
  } catch {
    // Non-blocking fallback
  }
}

function upsertMobileCitizen(record: MobileCitizenRecord): MobileCitizenRecord {
  const existingKey =
    Array.from(registeredCitizensStore.values()).find(
      (c) =>
        c.id === record.id ||
        (record.phone && c.phone && c.phone === record.phone) ||
        (record.email && c.email && c.email.toLowerCase() === record.email.toLowerCase())
    )?.id ?? record.id;

  const finalRecord: MobileCitizenRecord = { ...record, id: existingKey };
  registeredCitizensStore.set(existingKey, finalRecord);

  const url = getSupabaseBaseUrl();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (url && serviceKey) {
    void fetch(`${url}/rest/v1/pnc_mobile_citizens`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        id: finalRecord.id,
        full_name: finalRecord.fullName,
        phone: finalRecord.phone,
        email: finalRecord.email ?? '',
        province_code: finalRecord.provinceCode,
        commune: finalRecord.commune,
        source_origin: finalRecord.sourceOrigin,
        registered_at: finalRecord.registeredAt,
      }),
    }).catch(() => undefined);
  }
  return finalRecord;
}

let cachedJwksUrl = '';
let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getSupabaseBaseUrl(): string {
  return (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
}

function getSupabaseJwks() {
  const baseUrl = getSupabaseBaseUrl();
  const explicit = process.env.SUPABASE_JWKS_URL?.trim();
  const jwksUrl = explicit || (baseUrl ? `${baseUrl}/auth/v1/.well-known/jwks.json` : '');
  if (!jwksUrl) return null;
  if (jwksUrl !== cachedJwksUrl || !cachedJwks) {
    const parsed = new URL(jwksUrl);
    if (parsed.protocol !== 'https:') return null;
    cachedJwksUrl = jwksUrl;
    cachedJwks = createRemoteJWKSet(parsed);
  }
  return cachedJwks;
}

function timingSafeSecretEqual(expected: string, provided: string): boolean {
  const hashA = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(provided, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getAllowedOrigins(req: Request): Set<string> {
  const allowed = new Set<string>();

  const configuredOrigin = process.env.PNC_COMMAND_ORIGIN?.trim();
  if (configuredOrigin) {
    for (const part of configuredOrigin.split(',')) {
      const trimmed = part.trim().replace(/\/+$/, '');
      if (trimmed && trimmed !== '*') {
        allowed.add(trimmed);
      }
    }
  }

  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }

  const forwardedHost = req.get('x-forwarded-host') || req.get('host');
  const forwardedProto = req.get('x-forwarded-proto') || req.protocol || 'https';
  if (forwardedHost) {
    allowed.add(`${forwardedProto.split(',')[0].trim()}://${forwardedHost.split(',')[0].trim()}`);
  }

  return allowed;
}

function applyStrictCors(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  if (origin) {
    const allowed = getAllowedOrigins(req);
    const normalized = origin.trim().replace(/\/+$/, '');
    if (allowed.has(normalized)) {
      res.setHeader('Access-Control-Allow-Origin', normalized);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-API-Key, X-PNC-Signature, X-Requested-With'
      );
    } else if (req.method === 'OPTIONS') {
      res.status(403).json({ error: 'Origine non autorisée par PNC_COMMAND_ORIGIN.' });
      return;
    }
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  next();
}

export async function requireSupabaseOperator(
  req: RawBodyRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification Supabase requise.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Jeton Supabase absent.' });
    return;
  }

  // 0) Vérification d'un jeton institutionnel SICS signé par le serveur
  const sicsClaims = verifySicsToken(token);
  if (sicsClaims) {
    req.operatorUser = {
      uid: sicsClaims.uid,
      email: sicsClaims.email,
      emailVerified: true,
      sicsClaims,
    };
    next();
    return;
  }

  // 1) Vérification locale HS256 si SUPABASE_JWT_SECRET est configuré
  const jwtSecret = process.env.SUPABASE_JWT_SECRET?.trim();
  if (jwtSecret) {
    try {
      const { payload } = await jwtVerify(token, new TextEncoder().encode(jwtSecret));
      const uid = typeof payload.sub === 'string' ? payload.sub : '';
      const email = typeof payload.email === 'string' ? payload.email : undefined;
      if (uid) {
        req.operatorUser = { uid, email, emailVerified: true };
        next();
        return;
      }
    } catch {
      // Fallback vers JWKS ou API /auth/v1/user
    }
  }

  // 2) Vérification via JWKS asymétrique Supabase
  const jwks = getSupabaseJwks();
  if (jwks) {
    try {
      const { payload } = await jwtVerify(token, jwks);
      const uid = typeof payload.sub === 'string' ? payload.sub : '';
      const email = typeof payload.email === 'string' ? payload.email : undefined;
      if (uid) {
        req.operatorUser = { uid, email, emailVerified: true };
        next();
        return;
      }
    } catch {
      // Fallback vers /auth/v1/user si le projet signe en HS256
    }
  }

  // 3) Vérification directe HTTPS auprès de Supabase Auth (/auth/v1/user)
  const supabaseUrl = getSupabaseBaseUrl();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (supabaseUrl && anonKey) {
    try {
      const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: anonKey,
        },
        signal: AbortSignal.timeout(5000),
      });
      if (userRes.ok) {
        const userJson = (await userRes.json()) as {
          id?: unknown;
          email?: unknown;
          email_confirmed_at?: unknown;
        };
        if (typeof userJson.id === 'string' && userJson.id.length > 0) {
          req.operatorUser = {
            uid: userJson.id,
            email: typeof userJson.email === 'string' ? userJson.email : undefined,
            emailVerified: Boolean(userJson.email_confirmed_at),
          };
          next();
          return;
        }
      }
    } catch {
      // Fall through to 401
    }
  }

  res.status(401).json({ error: 'Session Supabase invalide ou expirée.' });
}

const mobileWebhookSchema = z.object({
  id: z.string().trim().min(1).max(120).optional(),
  reference: z.string().trim().min(2).max(64).optional(),
  event: z.string().trim().min(1).max(80).optional(),
  eventType: z.string().trim().min(1).max(80).optional(),
  type_incident: z.string().trim().min(2).max(120).optional(),
  typeLabel: z.string().trim().min(2).max(120).optional(),
  type: z.string().trim().min(2).max(120).optional(),
  isSos: z.boolean().optional(),
  niveau_urgence: z.enum(['faible', 'moyen', 'eleve', 'critique']).optional(),
  priority: z.enum(['Critique', 'Élevée', 'Normale']).optional(),
  provinceCode: z.string().trim().min(2).max(16).optional(),
  province: z.string().trim().min(2).max(100).optional(),
  commune: z.string().trim().max(100).optional(),
  location: z.string().trim().max(200).optional(),
  adresse: z.string().trim().max(200).optional(),
  reporter: z.string().trim().max(160).optional(),
  citoyen: z.string().trim().max(160).optional(),
  telephone: z.string().trim().max(40).optional(),
  description: z.string().trim().max(1500).optional(),
  message: z.string().trim().max(1500).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  lon: z.coerce.number().min(-180).max(180).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  citoyenId: z.string().trim().max(120).optional(),
  email: z.string().trim().email().max(160).optional(),
});

function broadcastEventToOperators(event: MobileWebhookEvent): void {
  const frame = `event: mobile_event\ndata: ${JSON.stringify(event)}\n\n`;
  for (const res of streamSubscribers) {
    try {
      res.write(frame);
    } catch {
      streamSubscribers.delete(res);
    }
  }
}

export const commandGatewayRouter = express.Router();
commandGatewayRouter.use(applyStrictCors);

// 1. Endpoint Webhook appelé par l'application mobile (authentifié via PNC_COMMAND_API_KEY)
commandGatewayRouter.post('/webhook', (req: RawBodyRequest, res: Response) => {
  const configuredApiKey = process.env.PNC_COMMAND_API_KEY?.trim();
  if (!configuredApiKey) {
    res.status(503).json({
      error:
        'PNC_COMMAND_API_KEY non configurée sur le Centre de Commandement (ajoutez-la dans Paramètres → Secrets).',
    });
    return;
  }

  // Vérification optionnelle de l'en-tête Origin si PNC_COMMAND_ORIGIN est défini
  const configuredOrigin = process.env.PNC_COMMAND_ORIGIN?.trim();
  const reqOrigin = req.headers.origin?.trim().replace(/\/+$/, '');
  if (configuredOrigin && reqOrigin) {
    const allowed = getAllowedOrigins(req);
    if (!allowed.has(reqOrigin)) {
      res.status(403).json({ error: 'Origine requête non autorisée.' });
      return;
    }
  }

  // Vérification stricte de PNC_COMMAND_API_KEY (x-api-key ou Bearer)
  const headerApiKey = req.header('x-api-key')?.trim();
  const authHeader = req.headers.authorization;
  const bearerKey = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const providedKey = headerApiKey || bearerKey;

  if (!providedKey || !timingSafeSecretEqual(configuredApiKey, providedKey)) {
    res.status(401).json({ error: 'Clé API PNC_COMMAND_API_KEY invalide ou manquante.' });
    return;
  }

  // Vérification HMAC-SHA256 optionnelle si x-pnc-signature est fourni par le mobile
  const signatureHeader = req.header('x-pnc-signature')?.trim();
  if (signatureHeader) {
    const sessionSecret = process.env.SESSION_SECRET?.trim() || EPHEMERAL_SESSION_SECRET;
    const rawPayload = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
    const expectedHex = crypto.createHmac('sha256', sessionSecret).update(rawPayload).digest('hex');
    const providedHex = signatureHeader.replace(/^sha256=/i, '').toLowerCase();
    if (!timingSafeSecretEqual(expectedHex, providedHex)) {
      res.status(401).json({ error: 'Signature HMAC x-pnc-signature invalide.' });
      return;
    }
  }

  const parsed = mobileWebhookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Payload webhook mobile invalide.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const data = parsed.data;
  const rawEventType = (data.event || data.eventType || '').toLowerCase();
  if (
    rawEventType === 'citoyen.inscription' ||
    rawEventType === 'citizen.registered' ||
    rawEventType === 'user.registered'
  ) {
    const resolvedProv = resolveProvince(data.provinceCode || data.province || 'CD10', -4.3217, 15.3125);
    const citizen = upsertMobileCitizen({
      id: (data.citoyenId || data.id || `cit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`).slice(0, 120),
      fullName: (data.citoyen || data.reporter || 'Citoyen inscrit').slice(0, 120),
      phone: (data.telephone || '').slice(0, 40),
      email: data.email,
      provinceCode: resolvedProv.pcode,
      commune: (data.commune || resolvedProv.capital || 'Kinshasa').slice(0, 100),
      registeredAt: new Date().toISOString(),
      sourceOrigin: reqOrigin || 'app_citoyen',
    });
    res.status(201).json({
      accepted: true,
      citizen,
      registeredCitizensCount: registeredCitizensStore.size,
    });
    return;
  }

  const rawLat = data.latitude ?? data.lat ?? -4.3217;
  const rawLng = data.longitude ?? data.lng ?? data.lon ?? 15.3125;

  if (!isInDrcBounds(rawLat, rawLng)) {
    res.status(400).json({
      error: 'Coordonnées GPS hors limites nationales de la RDC.',
    });
    return;
  }

  const resolvedProv = resolveProvince(data.provinceCode || data.province || '', rawLat, rawLng);

  let priority: 'Critique' | 'Élevée' | 'Normale' = data.priority ?? 'Élevée';
  if (!data.priority && data.niveau_urgence) {
    if (data.niveau_urgence === 'critique') priority = 'Critique';
    else if (data.niveau_urgence === 'eleve') priority = 'Élevée';
    else priority = 'Normale';
  }

  const typeLabel =
    data.typeLabel ||
    data.type_incident ||
    data.type ||
    (data.isSos === false ? 'Signalement mobile' : 'Alerte SOS Mobile');

  const isSos =
    data.isSos !== undefined
      ? data.isSos
      : priority === 'Critique' || typeLabel.toLowerCase().includes('sos');

  const id = (data.id || `mob-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`)
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 120);

  const existingIndex = eventsStore.findIndex((e) => e.id === id);
  if (existingIndex >= 0) {
    res.status(200).json({
      accepted: true,
      idempotent: true,
      event: eventsStore[existingIndex],
    });
    return;
  }

  const reference = (
    data.reference || `MOB-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`
  ).slice(0, 64);

  const reporterParts = [data.reporter || data.citoyen, data.telephone].filter(Boolean);
  const reporter = (reporterParts.join(' · ') || 'Application Mobile Citoyenne').slice(0, 160);

  const event: MobileWebhookEvent = {
    id,
    reference,
    eventType: (data.event || data.eventType || 'sos.created').slice(0, 80),
    typeLabel: typeLabel.slice(0, 120),
    isSos,
    priority,
    provinceCode: resolvedProv.pcode,
    commune: (data.commune || resolvedProv.capital || 'Kinshasa').slice(0, 100),
    location: (data.location || data.adresse || 'Position GPS mobile').slice(0, 200),
    reporter,
    gps: `${rawLat.toFixed(5)}, ${rawLng.toFixed(5)}`,
    latitude: Number(rawLat.toFixed(6)),
    longitude: Number(rawLng.toFixed(6)),
    description: (
      data.description ||
      data.message ||
      'Alerte transmise depuis l’application mobile PNC.'
    ).slice(0, 1500),
    receivedAt: new Date().toISOString(),
    acknowledged: false,
    sourceOrigin: reqOrigin || 'serveur-mobile',
  };

  eventsStore.unshift(event);
  if (eventsStore.length > MAX_STORED_EVENTS) {
    eventsStore.length = MAX_STORED_EVENTS;
  }

  broadcastEventToOperators(event);

  res.status(201).json({
    accepted: true,
    idempotent: false,
    event,
  });
});

// 2. Statut de configuration de la passerelle (pour les opérateurs authentifiés)
commandGatewayRouter.get(
  '/status',
  requireSupabaseOperator,
  async (_req: RawBodyRequest, res: Response) => {
    await hydrateCitizensFromSupabase();
    const status: CommandGatewayStatus = {
      webhookPath: '/api/command/webhook',
      apiKeyConfigured: Boolean(process.env.PNC_COMMAND_API_KEY?.trim()),
      originConfigured: Boolean(process.env.PNC_COMMAND_ORIGIN?.trim()),
      sessionSecretConfigured: Boolean(process.env.SESSION_SECRET?.trim()),
      receivedCount: eventsStore.length,
      pendingCount: eventsStore.filter((e) => !e.acknowledged).length,
      connectedStreams: streamSubscribers.size,
      registeredCitizensCount: registeredCitizensStore.size,
    };
    res.json(status);
  }
);

// 2b. Liste des citoyens inscrits sur l'application mobile PNC Citoyen
commandGatewayRouter.get(
  '/citizens',
  requireSupabaseOperator,
  async (_req: RawBodyRequest, res: Response) => {
    await hydrateCitizensFromSupabase();
    const citizens = Array.from(registeredCitizensStore.values());
    res.json({
      count: citizens.length,
      citizens,
    });
  }
);

// 2c. Inscription citoyen depuis l'application mobile PNC Citoyen (ou sync opérateur)
commandGatewayRouter.post('/citizens/register', async (req: RawBodyRequest, res: Response, next: NextFunction) => {
  const configuredApiKey = process.env.PNC_COMMAND_API_KEY?.trim();
  const headerApiKey = req.header('x-api-key')?.trim();
  if (configuredApiKey && headerApiKey && timingSafeSecretEqual(configuredApiKey, headerApiKey)) {
    next();
    return;
  }
  await requireSupabaseOperator(req, res, next);
}, (req: RawBodyRequest, res: Response) => {
  const citizenSchema = z.object({
    id: z.string().trim().max(120).optional(),
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().trim().max(40).default(''),
    email: z.string().trim().email().max(160).optional(),
    provinceCode: z.string().trim().min(2).max(16).default('CD10'),
    commune: z.string().trim().max(100).default(''),
  });
  const parsed = citizenSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Données citoyen invalides.' });
    return;
  }
  const d = parsed.data;
  const resolvedProv = resolveProvince(d.provinceCode, -4.3217, 15.3125);
  const citizen = upsertMobileCitizen({
    id: d.id || `cit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    fullName: d.fullName,
    phone: d.phone,
    email: d.email,
    provinceCode: resolvedProv.pcode,
    commune: d.commune || resolvedProv.capital || 'Kinshasa',
    registeredAt: new Date().toISOString(),
    sourceOrigin: req.operatorUser ? 'portail_pnc' : 'app_citoyen',
  });
  res.status(201).json({
    citizen,
    registeredCitizensCount: registeredCitizensStore.size,
  });
});

// 3. Liste des événements mobiles reçus (pour les opérateurs authentifiés)
commandGatewayRouter.get(
  '/events',
  requireSupabaseOperator,
  (_req: RawBodyRequest, res: Response) => {
    res.json({ events: eventsStore });
  }
);

// 4. Marquage d'un événement comme synchronisé dans Firestore
commandGatewayRouter.post(
  '/events/:id/ack',
  requireSupabaseOperator,
  (req: RawBodyRequest, res: Response) => {
    const event = eventsStore.find((e) => e.id === req.params.id);
    if (!event) {
      res.status(404).json({ error: 'Événement mobile introuvable.' });
      return;
    }
    event.acknowledged = true;
    res.json({ event });
  }
);

// 5. Flux temps réel SSE vers le tableau de bord opérateur
commandGatewayRouter.get(
  '/stream',
  requireSupabaseOperator,
  (req: RawBodyRequest, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    res.write(`event: snapshot\ndata: ${JSON.stringify({ events: eventsStore })}\n\n`);
    streamSubscribers.add(res);

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 25_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      streamSubscribers.delete(res);
    });
  }
);
