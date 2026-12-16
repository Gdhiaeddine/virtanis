/**
 * Virtanis Shared Package
 * Common types and utilities for frontend and backend.
 */

export * from './rbac.js';
// Session types are re-exported from rbac to avoid duplicate UserRole export
export { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS, getSessionCookieOptions } from './session.js';
export type { SessionPayload } from './session.js';