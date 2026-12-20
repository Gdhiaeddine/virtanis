import crypto from 'node:crypto';
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { getAuthSecret } from './session.js';

import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from './public.decorator.js';

export const CSRF_COOKIE_NAME = 'virtanis_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

function hashToken(token: string): string {
  return crypto
    .createHmac('sha256', getAuthSecret())
    .update(token)
    .digest('base64url');
}

export function getCsrfCookieOptions() {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    name: CSRF_COOKIE_NAME,
    httpOnly: false, // JavaScript must read it for double-submit pattern
    sameSite: isProduction ? ('none' as const) : ('lax' as const),
    secure: isProduction,
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7 days
  };
}

/**
 * Creates a new CSRF token pair (raw token for cookie, hash for verification)
 */
export function createCsrfTokenPair(): { token: string; hash: string } {
  const token = generateCsrfToken();
  return { token, hash: hashToken(token) };
}

/**
 * Verifies a CSRF token from header against the cookie hash
 */
export function verifyCsrfToken(headerToken: string | undefined, cookieHash: string | undefined): boolean {
  if (!headerToken || !cookieHash) return false;
  const expectedHash = hashToken(headerToken);
  const headerBuf = Buffer.from(expectedHash, 'utf8');
  const cookieBuf = Buffer.from(cookieHash, 'utf8');
  if (headerBuf.length !== cookieBuf.length) return false;
  return crypto.timingSafeEqual(headerBuf, cookieBuf);
}

/**
 * Guard that validates CSRF token on state-changing requests.
 * Skips validation for:
 * - Safe methods (GET, HEAD, OPTIONS)
 * - Public endpoints marked with @Public()
 * - Webhook endpoints (verified by signature)
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    // Public endpoints authenticate with their own mechanism or not at all.
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    // Skip safe methods
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      return true;
    }

    const cookieHash = request.cookies?.[CSRF_COOKIE_NAME];
    const headerToken = request.headers[CSRF_HEADER_NAME];

    if (!verifyCsrfToken(headerToken, cookieHash)) {
      throw new ForbiddenException('Invalid or missing CSRF token');
    }

    return true;
  }
}

/**
 * Middleware to ensure CSRF cookie exists on every response
 * (sets a new token if missing or rotated)
 */
export function csrfCookieMiddleware() {
  return (req: any, res: any, next: () => void) => {
    const cookieOptions = getCsrfCookieOptions();
    const existingHash = req.cookies?.[CSRF_COOKIE_NAME];

    if (!existingHash) {
      const { token, hash } = createCsrfTokenPair();
      res.cookie(cookieOptions.name, hash, cookieOptions);
      // Also expose token for JavaScript to read (double-submit pattern)
      res.cookie(`${CSRF_COOKIE_NAME}_token`, token, { ...cookieOptions, httpOnly: false });
    }

    next();
  };
}