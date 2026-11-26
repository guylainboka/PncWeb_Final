import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { Pool, type PoolClient } from 'pg';
import { z } from 'zod';

// ----------------------------------------------------------------------------
// CONFIGURATION & POOL POSTGRESQL / POSTGIS (Aucune donnée ni secret en dur)
// ----------------------------------------------------------------------------
let pgPool: Pool | null = null;

function getDbPool(): Pool | null {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) return null;

  if (!pgPool) {
    pgPool = new Pool({
      connectionString,
      max: 20,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl:
        process.env.PGSSLMODE === 'disable'
          ? false
          : connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
            ? false
            : { rejectUnauthorized: true },
    });
  }
  return pgPool;
}

// Clé JWT en mémoire uniquement si la variable d'environnement n'est pas définie
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);
let remoteJwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getRemoteJwks() {
  const jwksUrl = process.env.SUPABASE_JWKS_URL?.trim();
  if (!jwksUrl) return null;
  if (!remoteJwks) {
    const parsed = new URL(jwksUrl);
    if (parsed.protocol !== 'https:') {
      throw new Error('SUPABASE_JWKS_URL doit utiliser HTTPS.');
    }
    remoteJwks = createRemoteJWKSet(parsed);
  }
  return remoteJwks;
}

interface AuthenticatedRequest extends Request {
  authUser?: {
    sub: string;
    role: string;
  };
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requireJwtAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Jeton Bearer requis.' });
      return;
    }

    const token = header.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'Jeton Bearer vide.' });
      return;
    }

    const jwks = getRemoteJwks();
    let payloadSub: string | undefined;
    let payloadRole = 'authenticated';

    if (jwks) {
      const verified = await jwtVerify(token, jwks);
      payloadSub = typeof verified.payload.sub === 'string' ? verified.payload.sub : undefined;
      payloadRole = typeof verified.payload.role === 'string' ? verified.payload.role : 'authenticated';
    } else {
      const secretStr = process.env.SUPABASE_JWT_SECRET || process.env.JWT_SECRET;
      const secretKey = secretStr ? new TextEncoder().encode(secretStr) : EPHEMERAL_FALLBACK_KEY;
      const verified = await jwtVerify(token, secretKey);
      payloadSub = typeof verified.payload.sub === 'string' ? verified.payload.sub : undefined;
      payloadRole = typeof verified.payload.role === 'string' ? verified.payload.role : 'authenticated';
    }

    if (!payloadSub || !UUID_REGEX.test(payloadSub)) {
      res.status(401).json({ error: 'Identifiant utilisateur (sub UUID) absent ou invalide dans le jeton.' });
      return;
    }

    req.authUser = { sub: payloadSub, role: payloadRole };
    next();
  } catch {
    res.status(401).json({ error: 'Jeton d’authentification invalide ou expiré.' });
  }
}

async function withUserTransaction<T>(
  pool: Pool,
  userId: string,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Injection paramétrée du contexte utilisateur pour les politiques RLS PostgreSQL
    await client.query("SELECT set_config('app.current_user_id', $1, true)", [userId]);
    await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [userId]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// ----------------------------------------------------------------------------
// BUS TEMPS RÉEL SSE POUR NOTIFIER LE MOBILE LORS D'UN CHANGEMENT DE STATUT
// ----------------------------------------------------------------------------
interface SseSubscriber {
  citoyenId: string;
  alerteId: string;
  res: Response;
}
const sseSubscribers = new Set<SseSubscriber>();

function broadcastAlerteStatusUpdate(payload: {
  alerte_id: string;
  citoyen_id: string;
  ancien_statut: string;
  nouveau_statut: string;
  commentaire_agent: string | null;
  updated_at: string;
}) {
  const frame = `event: statut_updated\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const sub of sseSubscribers) {
    if (sub.citoyenId === payload.citoyen_id && sub.alerteId === payload.alerte_id) {
      sub.res.write(frame);
    }
  }
}

// ----------------------------------------------------------------------------
// SCHÉMAS DE VALIDATION ZOD (Emprise géographique stricte de la RDC)
// ----------------------------------------------------------------------------
const isValidHttpsMediaUrl = (value: string): boolean => {
  try {
    const u = new URL(value);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
};

const createAlerteSchema = z
  .object({
    id: z.string().uuid({ message: 'UUID v4 client requis pour garantir l’idempotence.' }),
    type_incident: z.string().trim().min(2).max(100),
    description: z.string().trim().min(5).max(2000),
    niveau_urgence: z.enum(['faible', 'moyen', 'eleve', 'critique']),
    latitude: z.number().min(-13.5).max(5.5),
    longitude: z.number().min(12.0).max(31.5),
    medias_urls: z
      .array(z.string().max(500).refine(isValidHttpsMediaUrl, 'URL média HTTPS requise'))
      .max(5)
      .default([]),
    created_at_device: z.string().datetime({ offset: true }),
  })
  .refine((data) => !(data.latitude === 0 && data.longitude === 0), {
    message: 'Les coordonnées GPS nulles (0, 0) sont rejetées.',
  });

const proximiteQuerySchema = z
  .object({
    lat: z.coerce.number().min(-13.5).max(5.5),
    lon: z.coerce.number().min(12.0).max(31.5),
    rayon_metres: z.coerce.number().int().min(100).max(100_000).default(10_000),
    categorie: z
      .enum(['commissariat', 'hopital', 'centre_sante', 'pompiers', 'protection_civile', 'ambulance'])
      .optional(),
  })
  .refine((q) => !(q.lat === 0 && q.lon === 0), {
    message: 'Coordonnées GPS invalides (0, 0).',
  });

const patchStatutSchema = z.object({
  statut: z.enum(['en_attente', 'pris_en_charge', 'resolu', 'fausse_alerte']),
  commentaire_agent: z.string().trim().max(1000).optional(),
});

// ----------------------------------------------------------------------------
// ROUTER EXPRESS /api/v1
// ----------------------------------------------------------------------------
export const mobileApiV1Router = express.Router();

// Endpoint utilitaire permettant de récupérer le schéma SQL exécutable
mobileApiV1Router.get('/schema.sql', async (_req, res) => {
  try {
    const filePath = path.resolve(process.cwd(), 'db', 'schema.sql');
    const sql = await fs.readFile(filePath, 'utf-8');
    res.type('text/plain; charset=utf-8').send(sql);
  } catch {
    res.status(500).json({ error: 'Impossible de charger db/schema.sql.' });
  }
});

// ----------------------------------------------------------------------------
// 1. POST /api/v1/alertes
//    Réception d'une alerte mobile avec idempotence hors-ligne via UUID client.
// ----------------------------------------------------------------------------
mobileApiV1Router.post(
  '/alertes',
  requireJwtAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const pool = getDbPool();
    if (!pool) {
      res.status(503).json({
        error: 'Base PostGIS non connectée (définissez DATABASE_URL dans les secrets serveur).',
      });
      return;
    }

    const parsed = createAlerteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Payload alerte invalide.',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const dto = parsed.data;
    const citoyenId = req.authUser!.sub;

    try {
      const outcome = await withUserTransaction(pool, citoyenId, async (client) => {
        // Insertion idempotente : le trigger before_insert_alerte calcule automatiquement
        // commune_detectee_id (ST_Contains) et commissariat_assigne_id (KNN vérifié).
        const insertRes = await client.query(
          `
          INSERT INTO public.alertes (
            id,
            citoyen_id,
            type_incident,
            description,
            niveau_urgence,
            geom,
            medias_urls,
            created_at_device
          )
          VALUES (
            $1::uuid,
            $2::uuid,
            $3,
            $4,
            $5,
            ST_SetSRID(ST_MakePoint($6, $7), 4326),
            $8::jsonb,
            $9::timestamptz
          )
          ON CONFLICT (id) DO NOTHING
          RETURNING
            id,
            type_incident,
            description,
            niveau_urgence,
            commune_detectee_id,
            commissariat_assigne_id,
            statut,
            medias_urls,
            created_at_device,
            created_at_server
          `,
          [
            dto.id,
            citoyenId,
            dto.type_incident,
            dto.description,
            dto.niveau_urgence,
            dto.longitude,
            dto.latitude,
            JSON.stringify(dto.medias_urls),
            dto.created_at_device,
          ]
        );

        if (insertRes.rowCount === 1) {
          return { status: 201 as const, idempotent: false, alerte: insertRes.rows[0] };
        }

        // L'UUID existe déjà : vérification stricte de propriété (idempotence hors-ligne)
        const existingRes = await client.query(
          `
          SELECT
            id,
            citoyen_id,
            type_incident,
            description,
            niveau_urgence,
            commune_detectee_id,
            commissariat_assigne_id,
            statut,
            medias_urls,
            created_at_device,
            created_at_server
          FROM public.alertes
          WHERE id = $1::uuid
          `,
          [dto.id]
        );

        if (existingRes.rowCount === 0 || existingRes.rows[0].citoyen_id !== citoyenId) {
          return { status: 409 as const, idempotent: false, alerte: null };
        }

        const { citoyen_id: _omit, ...safeAlerte } = existingRes.rows[0];
        return { status: 200 as const, idempotent: true, alerte: safeAlerte };
      });

      if (outcome.status === 409) {
        res.status(409).json({ error: 'Conflit UUID : identifiant déjà utilisé par un autre compte.' });
        return;
      }

      res.status(outcome.status).json({
        idempotent: outcome.idempotent,
        alerte: outcome.alerte,
      });
    } catch (err) {
      console.error('Erreur POST /api/v1/alertes:', err);
      res.status(500).json({ error: 'Erreur interne lors de la création de l’alerte.' });
    }
  }
);

// ----------------------------------------------------------------------------
// 2. GET /api/v1/infrastructures/proximite?lat=...&lon=...&rayon_metres=...
//    Récupération des commissariats et hôpitaux VÉRIFIÉS triés par distance exacte.
// ----------------------------------------------------------------------------
mobileApiV1Router.get('/infrastructures/proximite', async (req: Request, res: Response) => {
  const pool = getDbPool();
  if (!pool) {
    res.status(503).json({
      error: 'Base PostGIS non connectée (définissez DATABASE_URL dans les secrets serveur).',
    });
    return;
  }

  const parsed = proximiteQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Paramètres géographiques invalides (emprise RDC requise).',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { lat, lon, rayon_metres, categorie } = parsed.data;

  try {
    const queryRes = await pool.query(
      `
      SELECT
        id,
        nom,
        categorie,
        sous_categorie,
        telephone_urgence,
        adresse,
        commune_id,
        commune_nom,
        source_donnee,
        date_verification,
        latitude,
        longitude,
        distance_metres
      FROM public.get_secours_proches($1::double precision, $2::double precision, $3::int)
      WHERE ($4::text IS NULL OR categorie = $4::text)
      `,
      [lat, lon, rayon_metres, categorie ?? null]
    );

    res.json({
      centre: { lat, lon },
      rayon_metres,
      total: queryRes.rowCount ?? 0,
      infrastructures: queryRes.rows,
    });
  } catch (err) {
    console.error('Erreur GET /api/v1/infrastructures/proximite:', err);
    res.status(500).json({ error: 'Erreur lors du calcul spatial de proximité.' });
  }
});

// ----------------------------------------------------------------------------
// 3. GET /api/v1/referentiel/decoupage
//    Liste légère (SANS polygones MultiPolygon lourds) pour menus déroulants mobile.
// ----------------------------------------------------------------------------
mobileApiV1Router.get('/referentiel/decoupage', async (req: Request, res: Response) => {
  const pool = getDbPool();
  if (!pool) {
    res.status(503).json({
      error: 'Base PostGIS non connectée (définissez DATABASE_URL dans les secrets serveur).',
    });
    return;
  }

  const provinceId =
    typeof req.query.province_id === 'string' && UUID_REGEX.test(req.query.province_id)
      ? req.query.province_id
      : null;
  const villeTerritoireId =
    typeof req.query.ville_territoire_id === 'string' && UUID_REGEX.test(req.query.ville_territoire_id)
      ? req.query.ville_territoire_id
      : null;

  try {
    const [provincesRes, vtRes, csRes] = await Promise.all([
      pool.query(
        `
        SELECT id, nom, code_pcode, chef_lieu
        FROM public.provinces
        ORDER BY nom ASC
        `
      ),
      pool.query(
        `
        SELECT id, province_id, nom, type, code_pcode
        FROM public.villes_territoires
        WHERE ($1::uuid IS NULL OR province_id = $1::uuid)
        ORDER BY nom ASC
        `,
        [provinceId]
      ),
      pool.query(
        `
        SELECT c.id, c.ville_territoire_id, vt.province_id, c.nom, c.type, c.code_pcode
        FROM public.communes_secteurs c
        JOIN public.villes_territoires vt ON vt.id = c.ville_territoire_id
        WHERE ($1::uuid IS NULL OR vt.province_id = $1::uuid)
          AND ($2::uuid IS NULL OR c.ville_territoire_id = $2::uuid)
        ORDER BY c.nom ASC
        `,
        [provinceId, villeTerritoireId]
      ),
    ]);

    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({
      provinces: provincesRes.rows,
      villes_territoires: vtRes.rows,
      communes_secteurs: csRes.rows,
    });
  } catch (err) {
    console.error('Erreur GET /api/v1/referentiel/decoupage:', err);
    res.status(500).json({ error: 'Erreur lors du chargement du découpage administratif.' });
  }
});

// ----------------------------------------------------------------------------
// 4. PATCH /api/v1/alertes/:id/statut
//    Mise à jour du statut par un agent PNC habilité sur la zone territoriale
//    + audit trail + notification temps réel vers l'application mobile.
// ----------------------------------------------------------------------------
mobileApiV1Router.patch(
  '/alertes/:id/statut',
  requireJwtAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const pool = getDbPool();
    if (!pool) {
      res.status(503).json({
        error: 'Base PostGIS non connectée (définissez DATABASE_URL dans les secrets serveur).',
      });
      return;
    }

    const alerteId = req.params.id;
    if (!UUID_REGEX.test(alerteId)) {
      res.status(400).json({ error: 'Identifiant alerte UUID invalide.' });
      return;
    }

    const parsed = patchStatutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Payload de mise à jour invalide.',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const agentId = req.authUser!.sub;
    const { statut, commentaire_agent } = parsed.data;

    try {
      const result = await withUserTransaction(pool, agentId, async (client) => {
        // 1) Vérification stricte de l'habilitation PNC dans public.pnc_agents
        const agentRes = await client.query(
          `
          SELECT id, role, province_id, commune_id, commissariat_id, actif
          FROM public.pnc_agents
          WHERE id = $1::uuid AND actif = TRUE
          `,
          [agentId]
        );

        if (agentRes.rowCount === 0) {
          return { kind: 'forbidden_agent' as const };
        }
        const agent = agentRes.rows[0];

        // 2) Lecture verrouillée de l'alerte avec vérification territoriale explicite
        const currentRes = await client.query(
          `
          SELECT
            a.id,
            a.citoyen_id,
            a.statut AS ancien_statut,
            a.commune_detectee_id,
            a.commissariat_assigne_id,
            vt.province_id AS alerte_province_id
          FROM public.alertes a
          LEFT JOIN public.communes_secteurs cs ON cs.id = a.commune_detectee_id
          LEFT JOIN public.villes_territoires vt ON vt.id = cs.ville_territoire_id
          WHERE a.id = $1::uuid
          FOR UPDATE OF a
          `,
          [alerteId]
        );

        if (currentRes.rowCount === 0) {
          return { kind: 'not_found' as const };
        }

        const current = currentRes.rows[0];
        const hasTerritorialAccess =
          agent.role === 'superviseur_national' ||
          (agent.commissariat_id && agent.commissariat_id === current.commissariat_assigne_id) ||
          (agent.commune_id && agent.commune_id === current.commune_detectee_id) ||
          (agent.role === 'commandement_provincial' &&
            agent.province_id &&
            agent.province_id === current.alerte_province_id);

        if (!hasTerritorialAccess) {
          return { kind: 'forbidden_zone' as const };
        }

        // 3) Mise à jour du statut + journalisation immuable
        const updateRes = await client.query(
          `
          UPDATE public.alertes
          SET
            statut = $2,
            assigned_agent_id = $3::uuid,
            commentaire_agent = COALESCE($4, commentaire_agent),
            updated_at = NOW()
          WHERE id = $1::uuid
          RETURNING
            id,
            citoyen_id,
            statut,
            commune_detectee_id,
            commissariat_assigne_id,
            assigned_agent_id,
            commentaire_agent,
            updated_at
          `,
          [alerteId, statut, agentId, commentaire_agent ?? null]
        );

        await client.query(
          `
          INSERT INTO public.alerte_historique_statuts (
            alerte_id, ancien_statut, nouveau_statut, agent_id, commentaire
          )
          VALUES ($1::uuid, $2, $3, $4::uuid, $5)
          `,
          [alerteId, current.ancien_statut, statut, agentId, commentaire_agent ?? null]
        );

        return {
          kind: 'updated' as const,
          ancien_statut: current.ancien_statut as string,
          row: updateRes.rows[0],
        };
      });

      if (result.kind === 'forbidden_agent') {
        res.status(403).json({ error: 'Accès refusé : compte agent PNC inactif ou inexistant.' });
        return;
      }
      if (result.kind === 'not_found') {
        res.status(404).json({ error: 'Alerte introuvable.' });
        return;
      }
      if (result.kind === 'forbidden_zone') {
        res.status(403).json({
          error: 'Accès refusé : cette alerte est hors de votre commune/province de rattachement.',
        });
        return;
      }

      // Notification temps réel SSE vers le mobile du citoyen
      broadcastAlerteStatusUpdate({
        alerte_id: result.row.id,
        citoyen_id: result.row.citoyen_id,
        ancien_statut: result.ancien_statut,
        nouveau_statut: result.row.statut,
        commentaire_agent: result.row.commentaire_agent ?? null,
        updated_at: result.row.updated_at,
      });

      const { citoyen_id: _hiddenCitoyenId, ...safeResponse } = result.row;
      res.json({ alerte: safeResponse });
    } catch (err) {
      console.error('Erreur PATCH /api/v1/alertes/:id/statut:', err);
      res.status(500).json({ error: 'Erreur lors de la mise à jour du statut de l’alerte.' });
    }
  }
);

// ----------------------------------------------------------------------------
// 5. GET /api/v1/alertes/:id/stream (Server-Sent Events temps réel mobile)
//    Permet au citoyen propriétaire de suivre en direct le statut de son alerte.
// ----------------------------------------------------------------------------
mobileApiV1Router.get(
  '/alertes/:id/stream',
  requireJwtAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const pool = getDbPool();
    if (!pool) {
      res.status(503).json({ error: 'Base PostGIS non connectée.' });
      return;
    }

    const alerteId = req.params.id;
    if (!UUID_REGEX.test(alerteId)) {
      res.status(400).json({ error: 'Identifiant alerte UUID invalide.' });
      return;
    }

    const citoyenId = req.authUser!.sub;
    try {
      const ownerRes = await withUserTransaction(pool, citoyenId, async (client) => {
        return client.query(
          `SELECT id, statut, updated_at FROM public.alertes WHERE id = $1::uuid AND citoyen_id = $2::uuid`,
          [alerteId, citoyenId]
        );
      });

      if (ownerRes.rowCount === 0) {
        res.status(404).json({ error: 'Alerte introuvable ou non autorisée.' });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      res.write(`event: snapshot\ndata: ${JSON.stringify(ownerRes.rows[0])}\n\n`);

      const subscriber: SseSubscriber = { citoyenId, alerteId, res };
      sseSubscribers.add(subscriber);

      const keepAlive = setInterval(() => {
        res.write(': ping\n\n');
      }, 25_000);

      req.on('close', () => {
        clearInterval(keepAlive);
        sseSubscribers.delete(subscriber);
      });
    } catch (err) {
      console.error('Erreur GET /api/v1/alertes/:id/stream:', err);
      res.status(500).json({ error: 'Erreur lors de l’abonnement temps réel.' });
    }
  }
);
