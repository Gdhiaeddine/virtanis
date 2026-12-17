import crypto from 'node:crypto';
import { UnauthorizedException } from '@nestjs/common';
import { UserRole, isAdminRole as sharedIsAdminRole } from '@virtanis/shared/rbac';

export const SESSION_COOKIE_NAME = 'virtanis_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export function getAuthSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.APP_SECRET ||
    process.env.AUTH_SECRET ||
    'virtanis-local-dev-secret-change-in-production-2026'
  );
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;

  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

// Re-export shared types and functions
export type { UserRole };
export const isAdminRole = sharedIsAdminRole;

export interface SessionPayload {
  userId: string;
  email: string;
  role?: UserRole;
  sessionId?: string;
  exp: number;
}

export function createSessionToken(
  userId: string,
  email: string,
  role: UserRole = 'customer',
  sessionId?: string,
): string {
  const payload: SessionPayload = {
    userId,
    email: email.toLowerCase(),
    role,
    ...(sessionId ? { sessionId } : {}),
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined,
): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as SessionPayload;
    if (!parsed.userId || !parsed.email || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getSessionCookieOptions() {
  const isProduction = process.env.NODE_ENV === 'production';
  // Cross-site (different registrable domains: virtanis.net vs api.virtanis.net)
  // requires SameSite=None + Secure for credentials: 'include' to work.
  // In development (localhost), SameSite=Lax is fine since frontend+API share site.
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: isProduction ? ('none' as const) : ('lax' as const),
    secure: isProduction,
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

/** Resolves the session cookie or rejects with the contract's 401. */
export function requireSession(token: string | undefined): SessionPayload {
  const session = verifySessionToken(token);
  if (!session) throw new UnauthorizedException('Unauthorized');
  return session;
}
