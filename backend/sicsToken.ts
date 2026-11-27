import crypto from 'node:crypto';
import type { OperatorRole, PortalAccessMode, SicsPlatformInstitution, SnicsAccessLevel } from '../src/types/pnc.ts';

export const EPHEMERAL_SICS_SECRET = crypto.randomBytes(32).toString('hex');
const revokedBeforeByUid = new Map<string, number>();

export function revokeSicsUserSessions(uid: string): void {
  revokedBeforeByUid.set(uid, Date.now());
}

export function getSicsSigningSecret(): string {
  return process.env.SESSION_SECRET?.trim() || EPHEMERAL_SICS_SECRET;
}

export interface SicsTokenPayload {
  uid: string;
  loginId: string;
  email: string;
  displayName: string;
  institution: SicsPlatformInstitution;
  portalMode: PortalAccessMode;
  role: OperatorRole;
  accessLevel: SnicsAccessLevel;
  provinceCode: string;
  communeName: string;
  profileCompleted?: boolean;
  iat: number;
  exp: number;
}

export function signSicsToken(payload: Omit<SicsTokenPayload, 'iat' | 'exp'>): string {
  const now = Date.now();
  const full: SicsTokenPayload = {
    ...payload,
    iat: now,
    exp: now + 12 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSicsSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `sics.${encoded}.${sig}`;
}

export function verifySicsToken(token: string): SicsTokenPayload | null {
  if (!token.startsWith('sics.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSicsSigningSecret())
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(providedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SicsTokenPayload;
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    const revokedAt = revokedBeforeByUid.get(parsed.uid);
    if (revokedAt && (!parsed.iat || parsed.iat <= revokedAt)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hashScryptPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyScryptPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
