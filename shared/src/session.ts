/**
 * Shared session types for Virtanis authentication.
 * Used by both frontend and backend.
 */

export interface SessionPayload {
  userId: string;
  email: string;
  role?: string;
  sessionId?: string;
  exp: number;
}

export const SESSION_COOKIE_NAME = 'virtanis_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export function getSessionCookieOptions(isProduction = false) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isProduction,
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}