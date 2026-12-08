import { describe, expect, it } from 'vitest';
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  getSessionCookieOptions,
  isAdminRole,
  verifySessionToken,
} from './session.js';

describe('session token contract', () => {
  it('keeps the cookie name the frontend middleware reads', () => {
    // `frontend/proxy.ts` and the API proxies depend on this exact name.
    expect(SESSION_COOKIE_NAME).toBe('virtanis_session');
  });

  it('round-trips a customer session', () => {
    const token = createSessionToken('usr_1', 'Demo@Example.com', 'customer');
    const session = verifySessionToken(token);

    expect(session).not.toBeNull();
    expect(session?.userId).toBe('usr_1');
    expect(session?.email).toBe('demo@example.com');
    expect(session?.role).toBe('customer');
  });

  it('round-trips a staff session with its role', () => {
    const token = createSessionToken(
      'stf_1',
      'admin@virtanis.com',
      'super_admin',
    );
    expect(verifySessionToken(token)?.role).toBe('super_admin');
  });

  it('rejects tampered tokens', () => {
    const token = createSessionToken('usr_1', 'a@b.c');
    const [encoded, sig] = token.split('.');
    const forgedSig = sig.replace(/./, sig[0] === 'a' ? 'b' : 'a');

    expect(verifySessionToken(`${encoded}.${forgedSig}`)).toBeNull();
    expect(verifySessionToken('not-a-token')).toBeNull();
    expect(verifySessionToken(undefined)).toBeNull();
  });

  it('expires tokens in seven days and marks cookies httpOnly/lax', () => {
    const options = getSessionCookieOptions();

    expect(options.maxAge).toBe(60 * 60 * 24 * 7);
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe('lax');
    expect(options.path).toBe('/');
    expect(options.name).toBe(SESSION_COOKIE_NAME);
  });
});

describe('isAdminRole', () => {
  it('treats every non-customer role as staff', () => {
    expect(isAdminRole('customer')).toBe(false);
    expect(isAdminRole(undefined)).toBe(false);
    expect(isAdminRole('admin')).toBe(true);
    expect(isAdminRole('super_admin')).toBe(true);
    expect(isAdminRole('billing')).toBe(true);
  });
});
