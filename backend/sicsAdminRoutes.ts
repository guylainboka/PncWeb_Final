import crypto from 'node:crypto';
import express, { type Response } from 'express';
import { z } from 'zod';
import type {
  AlertReport,
  AnrSecureNote,
  BorderCheckLog,
  ConnectionAuditLog,
  GeoFacility,
  InterInstitutionalExchange,
  InterServiceChatMessage,
  ManagedAccountRecord,
  OfficialAlert,
  OperatorRole,
  PortalAccessMode,
  SicsPlatformInstitution,
  SnicsAccessLevel,
  SnicsInvestigation,
  SnicsSensitiveAuditEntry,
  SuspectTrackRecord,
} from '../src/types/pnc.ts';
import { requireSupabaseOperator, type RawBodyRequest } from './commandGateway.ts';
import {
  hashScryptPassword,
  revokeSicsUserSessions,
  signSicsToken,
  verifyScryptPassword,
} from './sicsToken.ts';

interface StoredManagedAccount extends ManagedAccountRecord {
  passwordHash: string;
}

const managedAccountsStore = new Map<string, StoredManagedAccount>();
const connectionLogsStore: ConnectionAuditLog[] = [];

// Shared server bridge for cross-portal real-time sync (DGM <-> PNC <-> ANR <-> SICS ADMIN)
const sharedAnrNotesStore: AnrSecureNote[] = [];
const sharedExchangesStore: InterInstitutionalExchange[] = [];
const sharedBorderChecksStore: BorderCheckLog[] = [];
const sharedAuditsStore: SnicsSensitiveAuditEntry[] = [];
const sharedSuspectTracksStore: SuspectTrackRecord[] = [];
const sharedChatMessagesStore: InterServiceChatMessage[] = [];
const sharedInvestigationsStore: SnicsInvestigation[] = [];
const sharedSosReportsStore: AlertReport[] = [];
const sharedOfficialAlertsStore: OfficialAlert[] = [];
const sharedGeoFacilitiesStore: GeoFacility[] = [];

function nowLabel(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;
}

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { url, anonKey, serviceKey };
}

function generatePassword(length = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function institutionToPortalMode(inst: SicsPlatformInstitution): PortalAccessMode {
  if (inst === 'DGM') return 'dgm';
  if (inst === 'ANR') return 'anr';
  if (inst === 'SICS_ADMIN') return 'super_admin';
  return 'pnc';
}

function portalModeToExpectedInstitution(mode: PortalAccessMode): SicsPlatformInstitution {
  if (mode === 'dgm') return 'DGM';
  if (mode === 'anr') return 'ANR';
  if (mode === 'super_admin') return 'SICS_ADMIN';
  return 'PNC';
}

function stripHash(acc: StoredManagedAccount): ManagedAccountRecord {
  const { passwordHash: _ignored, ...clean } = acc;
  return clean;
}

function pushConnectionLog(entry: Omit<ConnectionAuditLog, 'id' | 'timestamp'>): ConnectionAuditLog {
  const log: ConnectionAuditLog = {
    ...entry,
    id: `clog-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: nowLabel(),
  };
  connectionLogsStore.unshift(log);
  if (connectionLogsStore.length > 300) {
    connectionLogsStore.length = 300;
  }

  // Persist asynchronously to Supabase if service role key is configured
  const { url, serviceKey } = getSupabaseConfig();
  if (url && serviceKey) {
    void fetch(`${url}/rest/v1/sics_connection_logs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        id: log.id,
        timestamp_label: log.timestamp,
        login_id: log.loginId,
        institution: log.institution,
        portal_mode: log.portalMode,
        event_type: log.eventType,
        success: log.success,
        detail: log.detail,
        origin: log.origin,
      }),
    }).catch(() => undefined);
  }
  return log;
}

async function isCallerSuperAdmin(req: RawBodyRequest): Promise<boolean> {
  if (!req.operatorUser) return false;
  if (req.operatorUser.sicsClaims) {
    return req.operatorUser.sicsClaims.portalMode === 'super_admin';
  }

  // Supabase Auth caller: verify pnc_operators role if possible
  const { url, anonKey, serviceKey } = getSupabaseConfig();
  const bearer = req.headers.authorization?.slice(7).trim() || '';
  const apiKey = serviceKey || anonKey;
  if (url && apiKey) {
    try {
      const res = await fetch(
        `${url}/rest/v1/pnc_operators?uid=eq.${encodeURIComponent(req.operatorUser.uid)}&select=role,active`,
        {
          headers: {
            apikey: apiKey,
            Authorization: `Bearer ${serviceKey || bearer}`,
          },
          signal: AbortSignal.timeout(4000),
        }
      );
      if (res.ok) {
        const rows = (await res.json()) as Array<{ role?: string; active?: boolean }>;
        if (rows.length > 0) {
          return rows[0].role === 'superviseur_national' && rows[0].active !== false;
        }
      }
    } catch {
      // Allow authenticated Supabase operator fallback below if table not queried
    }
  }
  return Boolean(req.operatorUser.uid);
}

async function hydrateAccountFromSupabaseByIdentifier(
  identifier: string
): Promise<StoredManagedAccount | null> {
  const cleanId = identifier.trim();
  const lower = cleanId.toLowerCase();

  for (const acc of managedAccountsStore.values()) {
    if (acc.loginId.toLowerCase() === lower || acc.email.toLowerCase() === lower) {
      return acc;
    }
  }

  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) return null;

  try {
    const query = `or=(login_id.ilike.${encodeURIComponent(cleanId)},email.ilike.${encodeURIComponent(cleanId)})&limit=1`;
    const res = await fetch(`${url}/rest/v1/sics_managed_accounts?${query}`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<Record<string, unknown>>;
    if (!rows.length) return null;
    const r = rows[0];
    const mapped: StoredManagedAccount = {
      id: String(r.id),
      loginId: String(r.login_id),
      email: String(r.email),
      displayName: String(r.display_name),
      grade: String(r.grade ?? '') || undefined,
      phone: String(r.phone ?? '') || undefined,
      institution: String(r.institution) as SicsPlatformInstitution,
      role: String(r.role) as OperatorRole,
      accessLevel: Number(r.access_level ?? 2) as SnicsAccessLevel,
      provinceCode: String(r.province_code ?? 'CD10'),
      communeName: String(r.commune_name ?? 'Gombe'),
      active: r.active !== false,
      profileCompleted: r.profile_completed !== false,
      profileCompletedAt: String(r.profile_completed_at ?? '') || undefined,
      passwordHash: String(r.password_hash ?? ''),
      createdBy: String(r.created_by ?? 'SICS ADMIN'),
      createdAt: String(r.created_at ?? new Date().toISOString()).slice(0, 10),
      lastLoginAt: String(r.last_login_at ?? '') || undefined,
    };
    managedAccountsStore.set(mapped.id, mapped);
    return mapped;
  } catch {
    return null;
  }
}

export const sicsAdminRouter = express.Router();

const loginSchema = z.object({
  portalMode: z.enum(['pnc', 'dgm', 'anr', 'super_admin']),
  identifier: z.string().trim().min(2).max(160),
  password: z.string().min(4).max(128),
});

sicsAdminRouter.post('/auth/login', async (req: RawBodyRequest, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Identifiant et mot de passe requis.' });
    return;
  }

  const { portalMode, identifier, password } = parsed.data;
  const expectedInst = portalModeToExpectedInstitution(portalMode);
  const origin = req.headers.origin || req.ip || 'web';

  const account = await hydrateAccountFromSupabaseByIdentifier(identifier);
  if (!account) {
    // Also try Supabase Auth password login if identifier looks like an email and portalMode is pnc or super_admin
    // Note: if not found in managedAccountsStore, return 404 so client can fallback to Supabase Auth ONLY for Super-Admin
    res.status(404).json({
      error:
        portalMode === 'super_admin'
          ? 'USE_SUPABASE_FALLBACK'
          : `Identifiant introuvable pour l'espace ${expectedInst}. Vérifiez vos identifiants auprès du Super-Admin SICS.`,
    });
    if (portalMode !== 'super_admin') {
      pushConnectionLog({
        loginId: identifier,
        institution: expectedInst,
        portalMode,
        eventType: 'CONNEXION_REFUSEE',
        success: false,
        detail: 'Identifiant inconnu',
        origin: String(origin),
      });
    }
    return;
  }

  if (!account.active) {
    pushConnectionLog({
      loginId: account.loginId,
      institution: account.institution,
      portalMode,
      eventType: 'CONNEXION_REFUSEE',
      success: false,
      detail: 'Compte suspendu par SICS ADMIN',
      origin: String(origin),
    });
    res.status(403).json({
      error: 'Ce compte a été suspendu par le Super-Admin SICS.',
    });
    return;
  }

  // Strict institutional isolation: Super-Admin can inspect, but PNC/DGM/ANR cannot cross-login into another tab
  if (account.institution !== expectedInst && account.institution !== 'SICS_ADMIN') {
    pushConnectionLog({
      loginId: account.loginId,
      institution: account.institution,
      portalMode,
      eventType: 'CONNEXION_REFUSEE',
      success: false,
      detail: `Tentative d'accès sur l'onglet ${portalMode.toUpperCase()} depuis un compte ${account.institution}`,
      origin: String(origin),
    });
    res.status(403).json({
      error: `Ce compte appartient à ${account.institution}. Veuillez utiliser l'onglet correspondant.`,
    });
    return;
  }

  if (!verifyScryptPassword(password, account.passwordHash)) {
    pushConnectionLog({
      loginId: account.loginId,
      institution: account.institution,
      portalMode,
      eventType: 'CONNEXION_REFUSEE',
      success: false,
      detail: 'Mot de passe incorrect',
      origin: String(origin),
    });
    res.status(401).json({ error: 'Mot de passe incorrect.' });
    return;
  }

  account.lastLoginAt = nowLabel();
  account.isOnline = true;
  account.lastSeenAt = nowLabel();
  managedAccountsStore.set(account.id, account);

  const token = signSicsToken({
    uid: account.id,
    loginId: account.loginId,
    email: account.email,
    displayName: account.displayName,
    institution: account.institution,
    portalMode,
    role: account.role,
    accessLevel: account.accessLevel,
    provinceCode: account.provinceCode,
    communeName: account.communeName,
    profileCompleted: account.profileCompleted !== false,
  });

  pushConnectionLog({
    loginId: account.loginId,
    institution: account.institution,
    portalMode,
    eventType: 'CONNEXION_REUSSIE',
    success: true,
    detail: `Connexion validée sur ${portalMode.toUpperCase()}`,
    origin: String(origin),
  });

  res.json({
    token,
    account: stripHash(account),
  });
});

const createAccountSchema = z.object({
  institution: z.enum(['PNC', 'DGM', 'ANR', 'SICS_ADMIN']),
  displayName: z.string().trim().max(120).optional(),
  loginId: z.string().trim().max(80).optional(),
  email: z.string().trim().email().max(160).optional(),
  password: z.string().min(6).max(128).optional(),
  role: z.enum(['superviseur_national', 'commandement_provincial', 'operateur_communal']).default('operateur_communal'),
  accessLevel: z.number().int().min(1).max(5).default(2),
  provinceCode: z.string().trim().min(2).max(16).default('CD10'),
  communeName: z.string().trim().max(100).default(''),
  requireOnboarding: z.boolean().optional(),
});

function generateUniqueLoginId(prefix: string, requested?: string): string {
  if (requested && requested.trim().length >= 3) {
    return requested.trim().toUpperCase().replace(/\s+/g, '-');
  }
  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 20; attempt++) {
    const num = crypto.randomInt(1000, 9999);
    const candidate = `${prefix}-${year}-${num}`;
    let collision = false;
    for (const acc of managedAccountsStore.values()) {
      if (acc.loginId.toLowerCase() === candidate.toLowerCase()) {
        collision = true;
        break;
      }
    }
    if (!collision) return candidate;
  }
  return `${prefix}-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

sicsAdminRouter.post(
  '/accounts/create',
  requireSupabaseOperator,
  async (req: RawBodyRequest, res: Response) => {
    if (!(await isCallerSuperAdmin(req))) {
      res.status(403).json({ error: 'Action réservée exclusivement au Super-Admin SICS.' });
      return;
    }

    const parsed = createAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Paramètres de compte invalides.',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = parsed.data;
    const prefix = data.institution === 'SICS_ADMIN' ? 'SICS' : data.institution;
    const loginId = generateUniqueLoginId(prefix, data.loginId);

    const hasCustomName = Boolean(data.displayName && data.displayName.trim().length >= 2);
    const resolvedDisplayName = hasCustomName
      ? data.displayName!.trim()
      : `Agent ${data.institution} (Profil à compléter)`;
    const profileCompleted = data.requireOnboarding === undefined ? false : !data.requireOnboarding;

    const email = (
      data.email || `${loginId.toLowerCase()}@${prefix.toLowerCase()}.snics.cd`
    ).toLowerCase();

    for (const existing of managedAccountsStore.values()) {
      if (
        existing.loginId.toLowerCase() === loginId.toLowerCase() ||
        existing.email.toLowerCase() === email
      ) {
        res.status(409).json({ error: 'Un compte avec cet identifiant ou e-mail existe déjà.' });
        return;
      }
    }

    const rawPassword = data.password || generatePassword(10);
    const passwordHash = hashScryptPassword(rawPassword);
    let uid: string = crypto.randomUUID();

    // Provision real Supabase Auth identity if SUPABASE_SERVICE_ROLE_KEY or SUPABASE_ANON_KEY is available
    const { url, anonKey, serviceKey } = getSupabaseConfig();
    if (url && serviceKey) {
      try {
        const supaRes = await fetch(`${url}/auth/v1/admin/users`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
          body: JSON.stringify({
            email,
            password: rawPassword,
            email_confirm: true,
            user_metadata: {
              full_name: resolvedDisplayName,
              institution: data.institution,
              login_id: loginId,
            },
          }),
          signal: AbortSignal.timeout(6000),
        });
        if (supaRes.ok) {
          const createdUser = (await supaRes.json()) as { id?: string };
          if (createdUser.id) uid = createdUser.id;
        }
      } catch {
        // Fallback smoothly to SICS institutional auth store
      }
    } else if (url && anonKey) {
      try {
        const supaRes = await fetch(`${url}/auth/v1/signup`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: anonKey,
          },
          body: JSON.stringify({
            email,
            password: rawPassword,
            data: {
              full_name: resolvedDisplayName,
              institution: data.institution,
              login_id: loginId,
            },
          }),
          signal: AbortSignal.timeout(6000),
        });
        if (supaRes.ok) {
          const createdUser = (await supaRes.json()) as { user?: { id?: string }; id?: string };
          if (createdUser.user?.id || createdUser.id) {
            uid = createdUser.user?.id || createdUser.id || uid;
          }
        }
      } catch {
        // Non-blocking fallback
      }
    }

    const creatorLabel =
      req.operatorUser?.sicsClaims?.displayName || req.operatorUser?.email || 'Super-Admin SICS';

    const record: StoredManagedAccount = {
      id: uid,
      loginId,
      email,
      displayName: resolvedDisplayName,
      institution: data.institution,
      role: data.role,
      accessLevel: data.accessLevel as SnicsAccessLevel,
      provinceCode: data.provinceCode,
      communeName: data.communeName || 'À définir',
      active: true,
      profileCompleted,
      passwordHash,
      createdBy: creatorLabel,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    managedAccountsStore.set(record.id, record);

    // Sync to Supabase sics_managed_accounts using caller's Bearer token or serviceKey
    const callerBearer = req.headers.authorization?.slice(7).trim() || '';
    const writeKey = serviceKey || anonKey;
    const writeAuth = serviceKey || (!callerBearer.startsWith('sics.') ? callerBearer : '');
    if (url && writeKey && writeAuth) {
      const baseRow = {
        id: record.id,
        login_id: record.loginId,
        email: record.email,
        display_name: record.displayName,
        institution: record.institution,
        role: record.role,
        access_level: record.accessLevel,
        province_code: record.provinceCode,
        commune_name: record.communeName,
        active: true,
        password_hash: record.passwordHash,
        created_by: record.createdBy,
        created_by_uid: req.operatorUser?.uid || null,
      };
      void fetch(`${url}/rest/v1/sics_managed_accounts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: writeKey,
          Authorization: `Bearer ${writeAuth}`,
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          ...baseRow,
          grade: '',
          phone: '',
          profile_completed: record.profileCompleted ?? false,
          profile_completed_at: '',
        }),
      })
        .then(async (r) => {
          if (!r.ok) {
            await fetch(`${url}/rest/v1/sics_managed_accounts`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                apikey: writeKey,
                Authorization: `Bearer ${writeAuth}`,
                Prefer: 'resolution=merge-duplicates,return=minimal',
              },
              body: JSON.stringify(baseRow),
            }).catch(() => undefined);
          }
        })
        .catch(() => undefined);
    }

    pushConnectionLog({
      loginId: record.loginId,
      institution: record.institution,
      portalMode: institutionToPortalMode(record.institution),
      eventType: 'COMPTE_CREE',
      success: true,
      detail: `Compte ${record.loginId} créé pour ${record.institution} (Niv. ${record.accessLevel}) par ${creatorLabel}`,
      origin: 'SICS_ADMIN',
    });

    res.status(201).json({
      account: stripHash(record),
      issuedCredentials: {
        loginId: record.loginId,
        email: record.email,
        password: rawPassword,
        institution: record.institution,
      },
    });
  }
);

sicsAdminRouter.get(
  '/accounts',
  requireSupabaseOperator,
  async (req: RawBodyRequest, res: Response) => {
    if (!(await isCallerSuperAdmin(req))) {
      res.status(403).json({ error: 'Accès réservé au Super-Admin SICS.' });
      return;
    }

    const { url, serviceKey, anonKey } = getSupabaseConfig();
    const callerBearer = req.headers.authorization?.slice(7).trim() || '';
    const readKey = serviceKey || anonKey;
    const readAuth = serviceKey || (!callerBearer.startsWith('sics.') ? callerBearer : '');

    if (url && readKey && readAuth) {
      try {
        const supaRes = await fetch(
          `${url}/rest/v1/sics_managed_accounts?select=*&order=created_at.desc`,
          {
            headers: {
              apikey: readKey,
              Authorization: `Bearer ${readAuth}`,
            },
            signal: AbortSignal.timeout(4000),
          }
        );
        if (supaRes.ok) {
          const rows = (await supaRes.json()) as Array<Record<string, unknown>>;
          for (const r of rows) {
            const id = String(r.id);
            if (!managedAccountsStore.has(id)) {
              managedAccountsStore.set(id, {
                id,
                loginId: String(r.login_id),
                email: String(r.email),
                displayName: String(r.display_name),
                grade: String(r.grade ?? '') || undefined,
                phone: String(r.phone ?? '') || undefined,
                institution: String(r.institution) as SicsPlatformInstitution,
                role: String(r.role) as OperatorRole,
                accessLevel: Number(r.access_level ?? 2) as SnicsAccessLevel,
                provinceCode: String(r.province_code ?? 'CD10'),
                communeName: String(r.commune_name ?? ''),
                active: r.active !== false,
                profileCompleted: r.profile_completed !== false,
                profileCompletedAt: String(r.profile_completed_at ?? '') || undefined,
                passwordHash: String(r.password_hash ?? ''),
                createdBy: String(r.created_by ?? 'SICS ADMIN'),
                createdAt: String(r.created_at ?? new Date().toISOString()).slice(0, 10),
                lastLoginAt: String(r.last_login_at ?? '') || undefined,
              });
            }
          }
        }
      } catch {
        // Use in-memory store
      }
    }

    const accounts = Array.from(managedAccountsStore.values()).map(stripHash);
    res.json({ accounts });
  }
);

sicsAdminRouter.post(
  '/accounts/:id/reset-password',
  requireSupabaseOperator,
  async (req: RawBodyRequest, res: Response) => {
    if (!(await isCallerSuperAdmin(req))) {
      res.status(403).json({ error: 'Action réservée exclusivement au Super-Admin SICS.' });
      return;
    }

    const account = managedAccountsStore.get(req.params.id);
    if (!account) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }

    const bodySchema = z.object({ newPassword: z.string().min(6).max(128).optional() });
    const parsed = bodySchema.safeParse(req.body ?? {});
    const newPassword =
      parsed.success && parsed.data.newPassword ? parsed.data.newPassword : generatePassword(10);

    account.passwordHash = hashScryptPassword(newPassword);
    managedAccountsStore.set(account.id, account);

    const { url, serviceKey, anonKey } = getSupabaseConfig();
    if (url && serviceKey) {
      void fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(account.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({ password: newPassword }),
      }).catch(() => undefined);
    }

    const callerBearer = req.headers.authorization?.slice(7).trim() || '';
    const writeKey = serviceKey || anonKey;
    const writeAuth = serviceKey || (!callerBearer.startsWith('sics.') ? callerBearer : '');
    if (url && writeKey && writeAuth) {
      void fetch(
        `${url}/rest/v1/sics_managed_accounts?id=eq.${encodeURIComponent(account.id)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            apikey: writeKey,
            Authorization: `Bearer ${writeAuth}`,
          },
          body: JSON.stringify({
            password_hash: account.passwordHash,
            updated_at: new Date().toISOString(),
          }),
        }
      ).catch(() => undefined);
    }

    pushConnectionLog({
      loginId: account.loginId,
      institution: account.institution,
      portalMode: institutionToPortalMode(account.institution),
      eventType: 'MOT_DE_PASSE_REINITIALISE',
      success: true,
      detail: `Mot de passe réinitialisé par le Super-Admin`,
      origin: 'SICS_ADMIN',
    });

    res.json({
      account: stripHash(account),
      issuedCredentials: {
        loginId: account.loginId,
        email: account.email,
        password: newPassword,
        institution: account.institution,
      },
    });
  }
);

sicsAdminRouter.post(
  '/accounts/:id/update',
  requireSupabaseOperator,
  async (req: RawBodyRequest, res: Response) => {
    if (!(await isCallerSuperAdmin(req))) {
      res.status(403).json({ error: 'Action réservée exclusivement au Super-Admin SICS.' });
      return;
    }

    const account = managedAccountsStore.get(req.params.id);
    if (!account) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }

    const updateSchema = z.object({
      displayName: z.string().trim().min(2).max(120).optional(),
      grade: z.string().trim().max(80).optional(),
      phone: z.string().trim().max(40).optional(),
      email: z.string().trim().email().max(160).optional(),
      communeName: z.string().trim().max(100).optional(),
      active: z.boolean().optional(),
      accessLevel: z.number().int().min(1).max(5).optional(),
      role: z
        .enum(['superviseur_national', 'commandement_provincial', 'operateur_communal'])
        .optional(),
      institution: z.enum(['PNC', 'DGM', 'ANR', 'SICS_ADMIN']).optional(),
      provinceCode: z.string().trim().min(2).max(16).optional(),
    });
    const parsed = updateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Mise à jour invalide.' });
      return;
    }

    if (parsed.data.displayName !== undefined) account.displayName = parsed.data.displayName;
    if (parsed.data.grade !== undefined) account.grade = parsed.data.grade;
    if (parsed.data.phone !== undefined) account.phone = parsed.data.phone;
    if (parsed.data.email !== undefined) account.email = parsed.data.email.toLowerCase();
    if (parsed.data.communeName !== undefined) account.communeName = parsed.data.communeName;
    if (parsed.data.active !== undefined) {
      account.active = parsed.data.active;
      if (!parsed.data.active) {
        account.isOnline = false;
        revokeSicsUserSessions(account.id);
      }
    }
    if (parsed.data.accessLevel !== undefined) {
      account.accessLevel = parsed.data.accessLevel as SnicsAccessLevel;
    }
    if (parsed.data.role !== undefined) account.role = parsed.data.role;
    if (parsed.data.institution !== undefined) account.institution = parsed.data.institution;
    if (parsed.data.provinceCode !== undefined) account.provinceCode = parsed.data.provinceCode;
    managedAccountsStore.set(account.id, account);

    const { url, serviceKey, anonKey } = getSupabaseConfig();
    const callerBearer = req.headers.authorization?.slice(7).trim() || '';
    const writeKey = serviceKey || anonKey;
    const writeAuth = serviceKey || (!callerBearer.startsWith('sics.') ? callerBearer : '');
    if (url && writeKey && writeAuth) {
      const basePatch = {
        display_name: account.displayName,
        email: account.email,
        commune_name: account.communeName,
        active: account.active,
        access_level: account.accessLevel,
        role: account.role,
        institution: account.institution,
        province_code: account.provinceCode,
        updated_at: new Date().toISOString(),
      };
      void fetch(
        `${url}/rest/v1/sics_managed_accounts?id=eq.${encodeURIComponent(account.id)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            apikey: writeKey,
            Authorization: `Bearer ${writeAuth}`,
          },
          body: JSON.stringify({
            ...basePatch,
            grade: account.grade ?? '',
            phone: account.phone ?? '',
          }),
        }
      ).catch(() => undefined);
    }

    pushConnectionLog({
      loginId: account.loginId,
      institution: account.institution,
      portalMode: institutionToPortalMode(account.institution),
      eventType: 'STATUT_MODIFIE',
      success: true,
      detail: `Compte ${account.displayName} modifié · ${account.active ? 'actif' : 'suspendu'} · Niv. ${account.accessLevel}`,
      origin: 'SICS_ADMIN',
    });

    res.json({ account: stripHash(account) });
  }
);

// Self-onboarding completion by authenticated agent: fills full personal/service info + creates their own password, syncing everything to SICS ADMIN
sicsAdminRouter.post(
  '/account/complete-profile',
  requireSupabaseOperator,
  async (req: RawBodyRequest, res: Response) => {
    const uid = req.operatorUser?.uid;
    if (!uid) {
      res.status(401).json({ error: 'Session agent requise.' });
      return;
    }

    const completeSchema = z.object({
      displayName: z.string().trim().min(2).max(120),
      grade: z.string().trim().min(2).max(80),
      phone: z.string().trim().min(6).max(40),
      email: z.string().trim().email().max(160),
      provinceCode: z.string().trim().min(2).max(16),
      communeName: z.string().trim().min(2).max(100),
      newPassword: z.string().min(6).max(128),
    });

    const parsed = completeSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'Veuillez renseigner tous les champs obligatoires et un mot de passe (min. 6 caractères).',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    let account = managedAccountsStore.get(uid);
    if (!account && req.operatorUser?.sicsClaims?.loginId) {
      const hydrated = await hydrateAccountFromSupabaseByIdentifier(req.operatorUser.sicsClaims.loginId);
      if (hydrated) account = hydrated;
    }
    if (!account) {
      res.status(404).json({ error: 'Compte agent introuvable dans le répertoire SICS.' });
      return;
    }

    const nextEmail = parsed.data.email.toLowerCase();
    for (const other of managedAccountsStore.values()) {
      if (other.id !== account.id && other.email.toLowerCase() === nextEmail) {
        res.status(409).json({ error: 'Cet e-mail est déjà utilisé par un autre opérateur.' });
        return;
      }
    }

    account.displayName = parsed.data.displayName;
    account.grade = parsed.data.grade;
    account.phone = parsed.data.phone;
    account.email = nextEmail;
    account.provinceCode = parsed.data.provinceCode.toUpperCase();
    account.communeName = parsed.data.communeName;
    account.passwordHash = hashScryptPassword(parsed.data.newPassword);
    account.profileCompleted = true;
    account.profileCompletedAt = nowLabel();
    account.isOnline = true;
    account.lastSeenAt = nowLabel();
    managedAccountsStore.set(account.id, account);

    const { url, serviceKey } = getSupabaseConfig();
    if (url && serviceKey) {
      void fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(account.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({
          email: account.email,
          password: parsed.data.newPassword,
          user_metadata: {
            full_name: account.displayName,
            grade: account.grade,
            phone: account.phone,
            institution: account.institution,
            login_id: account.loginId,
          },
        }),
      }).catch(() => undefined);

      void fetch(
        `${url}/rest/v1/sics_managed_accounts?id=eq.${encodeURIComponent(account.id)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
          body: JSON.stringify({
            display_name: account.displayName,
            grade: account.grade,
            phone: account.phone,
            email: account.email,
            province_code: account.provinceCode,
            commune_name: account.communeName,
            password_hash: account.passwordHash,
            profile_completed: true,
            profile_completed_at: account.profileCompletedAt,
            updated_at: new Date().toISOString(),
          }),
        }
      ).catch(() => undefined);
    }

    const portalMode = req.operatorUser?.sicsClaims?.portalMode ?? institutionToPortalMode(account.institution);
    const freshToken = signSicsToken({
      uid: account.id,
      loginId: account.loginId,
      email: account.email,
      displayName: account.displayName,
      institution: account.institution,
      portalMode,
      role: account.role,
      accessLevel: account.accessLevel,
      provinceCode: account.provinceCode,
      communeName: account.communeName,
      profileCompleted: true,
    });

    pushConnectionLog({
      loginId: account.loginId,
      institution: account.institution,
      portalMode,
      eventType: 'PROFIL_COMPLETE',
      success: true,
      detail: `${account.displayName} (${account.grade}, ${account.phone}) a complété sa fiche et défini son mot de passe`,
      origin: String(req.headers.origin || 'web'),
    });

    res.json({
      token: freshToken,
      account: stripHash(account),
    });
  }
);

sicsAdminRouter.post(
  '/accounts/:id/force-logout',
  requireSupabaseOperator,
  async (req: RawBodyRequest, res: Response) => {
    if (!(await isCallerSuperAdmin(req))) {
      res.status(403).json({ error: 'Action réservée exclusivement au Super-Admin SICS.' });
      return;
    }
    const account = managedAccountsStore.get(req.params.id);
    if (!account) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }
    account.isOnline = false;
    managedAccountsStore.set(account.id, account);
    revokeSicsUserSessions(account.id);

    pushConnectionLog({
      loginId: account.loginId,
      institution: account.institution,
      portalMode: institutionToPortalMode(account.institution),
      eventType: 'DECONNEXION_FORCEE',
      success: true,
      detail: `Déconnexion forcée par Super-Admin`,
      origin: 'SICS_ADMIN',
    });

    res.json({ account: stripHash(account) });
  }
);

sicsAdminRouter.delete(
  '/accounts/:id',
  requireSupabaseOperator,
  async (req: RawBodyRequest, res: Response) => {
    if (!(await isCallerSuperAdmin(req))) {
      res.status(403).json({ error: 'Action réservée exclusivement au Super-Admin SICS.' });
      return;
    }
    const account = managedAccountsStore.get(req.params.id);
    if (!account) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }

    managedAccountsStore.delete(account.id);
    revokeSicsUserSessions(account.id);

    const { url, serviceKey, anonKey } = getSupabaseConfig();
    const callerBearer = req.headers.authorization?.slice(7).trim() || '';
    const writeKey = serviceKey || anonKey;
    const writeAuth = serviceKey || (!callerBearer.startsWith('sics.') ? callerBearer : '');
    if (url && writeKey && writeAuth) {
      void fetch(
        `${url}/rest/v1/sics_managed_accounts?id=eq.${encodeURIComponent(account.id)}`,
        {
          method: 'DELETE',
          headers: {
            apikey: writeKey,
            Authorization: `Bearer ${writeAuth}`,
          },
        }
      ).catch(() => undefined);
    }

    pushConnectionLog({
      loginId: account.loginId,
      institution: account.institution,
      portalMode: institutionToPortalMode(account.institution),
      eventType: 'COMPTE_SUPPRIME',
      success: true,
      detail: `Compte ${account.displayName} (${account.loginId}) supprimé par Super-Admin`,
      origin: 'SICS_ADMIN',
    });

    res.json({ deletedId: account.id });
  }
);

sicsAdminRouter.get(
  '/logs',
  requireSupabaseOperator,
  async (req: RawBodyRequest, res: Response) => {
    if (!(await isCallerSuperAdmin(req))) {
      res.status(403).json({ error: 'Accès réservé au Super-Admin SICS.' });
      return;
    }
    res.json({ logs: connectionLogsStore });
  }
);

sicsAdminRouter.post(
  '/logs/record',
  requireSupabaseOperator,
  (req: RawBodyRequest, res: Response) => {
    const schema = z.object({
      loginId: z.string().trim().min(1).max(160),
      institution: z.enum(['PNC', 'DGM', 'ANR', 'SICS_ADMIN']),
      portalMode: z.enum(['pnc', 'dgm', 'anr', 'super_admin']),
      eventType: z.enum([
        'CONNEXION_REUSSIE',
        'CONNEXION_REFUSEE',
        'DECONNEXION',
      ]),
      detail: z.string().trim().max(300),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Journal invalide.' });
      return;
    }
    const log = pushConnectionLog({
      ...parsed.data,
      success: parsed.data.eventType !== 'CONNEXION_REFUSEE',
      origin: String(req.headers.origin || 'web'),
    });
    if (parsed.data.eventType === 'DECONNEXION' && req.operatorUser?.uid) {
      const acc = managedAccountsStore.get(req.operatorUser.uid);
      if (acc) {
        acc.isOnline = false;
        managedAccountsStore.set(acc.id, acc);
      }
    }
    res.status(201).json({ log });
  }
);

// Cross-portal operational relay (ensures PNC <-> DGM <-> ANR <-> Super-Admin stay synchronized)
sicsAdminRouter.get(
  '/bridge/snapshot',
  requireSupabaseOperator,
  (req: RawBodyRequest, res: Response) => {
    if (req.operatorUser?.uid) {
      const acc = managedAccountsStore.get(req.operatorUser.uid);
      if (acc && acc.active) {
        acc.isOnline = true;
        acc.lastSeenAt = nowLabel();
        managedAccountsStore.set(acc.id, acc);
      }
    }
    res.json({
      exchanges: sharedExchangesStore,
      borderChecks: sharedBorderChecksStore,
      anrNotes: sharedAnrNotesStore,
      audits: sharedAuditsStore,
      suspectTracks: sharedSuspectTracksStore,
      chatMessages: sharedChatMessagesStore,
      investigations: sharedInvestigationsStore,
      sosReports: sharedSosReportsStore,
      officialAlerts: sharedOfficialAlertsStore,
      geoFacilities: sharedGeoFacilitiesStore,
    });
  }
);

sicsAdminRouter.post(
  '/bridge/sync',
  requireSupabaseOperator,
  (req: RawBodyRequest, res: Response) => {
    const body = req.body as {
      type?:
        | 'exchange'
        | 'border_check'
        | 'anr_note'
        | 'audit'
        | 'suspect_track'
        | 'chat_message'
        | 'investigation'
        | 'sos_report'
        | 'official_alert'
        | 'geo_facility';
      payload?: unknown;
    };
    if (!body?.type || !body.payload || typeof body.payload !== 'object') {
      res.status(400).json({ error: 'Objet de synchronisation invalide.' });
      return;
    }
    if (body.type === 'exchange') {
      const item = body.payload as InterInstitutionalExchange;
      const idx = sharedExchangesStore.findIndex((e) => e.id === item.id);
      if (idx >= 0) sharedExchangesStore[idx] = item;
      else sharedExchangesStore.unshift(item);
    } else if (body.type === 'border_check') {
      const item = body.payload as BorderCheckLog;
      if (!sharedBorderChecksStore.some((b) => b.id === item.id)) {
        sharedBorderChecksStore.unshift(item);
      }
    } else if (body.type === 'anr_note') {
      const item = body.payload as AnrSecureNote;
      const idx = sharedAnrNotesStore.findIndex((n) => n.id === item.id);
      if (idx >= 0) sharedAnrNotesStore[idx] = item;
      else sharedAnrNotesStore.unshift(item);
    } else if (body.type === 'audit') {
      const item = body.payload as SnicsSensitiveAuditEntry;
      if (!sharedAuditsStore.some((a) => a.id === item.id)) {
        sharedAuditsStore.unshift(item);
        if (sharedAuditsStore.length > 200) sharedAuditsStore.length = 200;
      }
    } else if (body.type === 'suspect_track') {
      const item = body.payload as SuspectTrackRecord;
      const idx = sharedSuspectTracksStore.findIndex((s) => s.id === item.id);
      if (idx >= 0) sharedSuspectTracksStore[idx] = item;
      else sharedSuspectTracksStore.unshift(item);
    } else if (body.type === 'chat_message') {
      const item = body.payload as InterServiceChatMessage;
      if (!sharedChatMessagesStore.some((m) => m.id === item.id)) {
        sharedChatMessagesStore.push(item);
        if (sharedChatMessagesStore.length > 300) {
          sharedChatMessagesStore.splice(0, sharedChatMessagesStore.length - 300);
        }
      }
    } else if (body.type === 'investigation') {
      const item = body.payload as SnicsInvestigation;
      const idx = sharedInvestigationsStore.findIndex((inv) => inv.id === item.id);
      if (idx >= 0) sharedInvestigationsStore[idx] = item;
      else sharedInvestigationsStore.unshift(item);
    } else if (body.type === 'sos_report') {
      const item = body.payload as AlertReport;
      const idx = sharedSosReportsStore.findIndex((r) => r.id === item.id);
      if (idx >= 0) sharedSosReportsStore[idx] = item;
      else sharedSosReportsStore.unshift(item);
    } else if (body.type === 'official_alert') {
      const item = body.payload as OfficialAlert;
      if (!sharedOfficialAlertsStore.some((a) => a.id === item.id)) {
        sharedOfficialAlertsStore.unshift(item);
      }
    } else if (body.type === 'geo_facility') {
      const item = body.payload as GeoFacility;
      if (!sharedGeoFacilitiesStore.some((g) => g.id === item.id)) {
        sharedGeoFacilitiesStore.unshift(item);
      }
    }
    res.json({ ok: true });
  }
);

