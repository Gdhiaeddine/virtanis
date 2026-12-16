/**
 * Shared session types for Virtanis authentication.
 * Used by both frontend and backend.
 */
export const SESSION_COOKIE_NAME = 'virtanis_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days
export function getSessionCookieOptions(isProduction = false) {
    return {
        name: SESSION_COOKIE_NAME,
        httpOnly: true,
        sameSite: 'lax',
        secure: isProduction,
        path: '/',
        maxAge: SESSION_MAX_AGE_SECONDS,
    };
}
