import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CronController } from '../cron/cron.controller.js';
import { ProvisionController } from '../provision/provision.controller.js';
import { AuthGuard } from './auth.guard.js';
import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  CsrfGuard,
  createCsrfTokenPair,
} from './csrf.js';
import { RolesGuard } from './roles.guard.js';
import { createSessionToken } from './session.js';

function httpContext(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;
}

function reflectorReturning(value: unknown) {
  return { getAllAndOverride: vi.fn(() => value) } as never;
}

describe('RolesGuard authorization boundaries', () => {
  it('allows routes without a role requirement', () => {
    const guard = new RolesGuard(reflectorReturning(undefined));
    expect(guard.canActivate(httpContext({ user: { role: 'customer' } }))).toBe(true);
  });

  it('requires an equal or higher role instead of accepting lower roles', () => {
    const guard = new RolesGuard(reflectorReturning(['admin']));
    const ctx = (role: string) => httpContext({ user: { role } });

    expect(guard.canActivate(ctx('admin'))).toBe(true);
    expect(guard.canActivate(ctx('super_admin'))).toBe(true);
    expect(() => guard.canActivate(ctx('support_agent'))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(ctx('tech_support'))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(ctx('billing'))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(ctx('customer'))).toThrow(ForbiddenException);
  });

  it('lets higher roles inherit lower role requirements', () => {
    const guard = new RolesGuard(reflectorReturning(['support_agent']));
    const ctx = (role: string) => httpContext({ user: { role } });

    expect(guard.canActivate(ctx('super_admin'))).toBe(true);
    expect(guard.canActivate(ctx('support_agent'))).toBe(true);
    expect(guard.canActivate(ctx('billing'))).toBe(true);
    expect(guard.canActivate(ctx('tech_support'))).toBe(true);
    expect(() => guard.canActivate(ctx('customer'))).toThrow(ForbiddenException);
  });

  it('rejects staff roles on customer-only routes', () => {
    const guard = new RolesGuard(reflectorReturning(['customer']));
    const ctx = (role: string) => httpContext({ user: { role } });

    expect(guard.canActivate(ctx('customer'))).toBe(true);
    expect(() => guard.canActivate(ctx('admin'))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(ctx('support_agent'))).toThrow(ForbiddenException);
  });

  it('rejects unauthenticated requests on role-restricted routes', () => {
    const guard = new RolesGuard(reflectorReturning(['admin']));
    expect(() => guard.canActivate(httpContext({}))).toThrow(ForbiddenException);
  });
});

describe('CsrfGuard public and protected boundaries', () => {
  it('skips safe methods', async () => {
    const guard = new CsrfGuard(reflectorReturning(false));
    await expect(
      guard.canActivate(httpContext({ method: 'GET', cookies: {}, headers: {} })),
    ).resolves.toBe(true);
  });

  it('skips endpoints marked @Public', async () => {
    const guard = new CsrfGuard(reflectorReturning(true));
    await expect(
      guard.canActivate(httpContext({ method: 'POST', cookies: {}, headers: {} })),
    ).resolves.toBe(true);
  });

  it('rejects state-changing requests without a CSRF token pair', async () => {
    const guard = new CsrfGuard(reflectorReturning(false));
    await expect(
      guard.canActivate(httpContext({ method: 'POST', cookies: {}, headers: {} })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('does not let custom headers bypass CSRF on protected routes', async () => {
    const guard = new CsrfGuard(reflectorReturning(false));
    const request = {
      method: 'POST',
      cookies: {},
      headers: {
        'x-provision-secret': 'secret',
        'x-contact-form': 'virtanis-contact-form',
        signature: 'deadbeef',
      },
    };
    await expect(guard.canActivate(httpContext(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('accepts a matching raw token and cookie hash', async () => {
    const guard = new CsrfGuard(reflectorReturning(false));
    const { token, hash } = createCsrfTokenPair();
    const request = {
      method: 'POST',
      cookies: { [CSRF_COOKIE_NAME]: hash },
      headers: { [CSRF_HEADER_NAME]: token },
    };
    await expect(guard.canActivate(httpContext(request))).resolves.toBe(true);
  });
});

describe('AuthGuard session isolation', () => {
  function prismaMock(options: {
    userSession?: Record<string, unknown> | null;
    staffSession?: Record<string, unknown> | null;
    user?: Record<string, unknown> | null;
    staff?: Record<string, unknown> | null;
  }) {
    const calls = {
      userSession: vi.fn(),
      staffSession: vi.fn(),
      user: vi.fn(),
      staff: vi.fn(),
    };
    const table = (name: keyof typeof calls, row: Record<string, unknown> | null | undefined) => ({
      where: (query: Record<string, unknown>) => {
        calls[name](query);
        return {
          first: async () => row ?? null,
          delete: async () => undefined,
        };
      },
    });
    return {
      calls,
      prisma: {
        orm: {
          UserSession: table('userSession', options.userSession),
          StaffSession: table('staffSession', options.staffSession),
          User: table('user', options.user ?? { id: 1 }),
          StaffMember: table('staff', options.staff ?? { id: 1, status: 'Active' }),
        },
      },
    };
  }

  it('accepts public routes without a token', async () => {
    const { prisma } = prismaMock({});
    const guard = new AuthGuard(reflectorReturning(true), prisma as never);
    await expect(guard.canActivate(httpContext({ cookies: {} }))).resolves.toBe(true);
  });

  it('rejects missing tokens on protected routes', async () => {
    const { prisma } = prismaMock({});
    const guard = new AuthGuard(reflectorReturning(false), prisma as never);
    await expect(guard.canActivate(httpContext({ cookies: {} }))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('verifies customer sessions against UserSession', async () => {
    const token = createSessionToken('usr_1', 'customer@example.com', 'customer', 'ses_customer');
    const { prisma, calls } = prismaMock({
      userSession: { id: 'ses_customer', userId: 7, expiresAt: null },
      user: { id: 7, uuid: 'usr_1', deletedAt: null },
    });
    const guard = new AuthGuard(reflectorReturning(false), prisma as never);
    const request = { cookies: { virtanis_session: token } };

    await expect(guard.canActivate(httpContext(request))).resolves.toBe(true);
    expect(calls.userSession).toHaveBeenCalledWith({ id: 'ses_customer' });
    expect(calls.staffSession).not.toHaveBeenCalled();
    expect((request as { user?: { userId: string } }).user?.userId).toBe('usr_1');
  });

  it('verifies staff sessions against StaffSession rather than UserSession', async () => {
    const token = createSessionToken('13', 'admin@virtanis.test', 'super_admin', 'ses_staff');
    const { prisma, calls } = prismaMock({
      staffSession: { id: 'ses_staff', staffId: 13, expiresAt: null },
      staff: { id: 13, status: 'Active', role: 'admin', email: 'admin@virtanis.test' },
    });
    const guard = new AuthGuard(reflectorReturning(false), prisma as never);
    const request = { cookies: { virtanis_session: token } };

    await expect(guard.canActivate(httpContext(request))).resolves.toBe(true);
    expect(calls.staffSession).toHaveBeenCalledWith({ id: 'ses_staff' });
    expect(calls.userSession).not.toHaveBeenCalled();
    // The database role wins over a stale role carried in the token.
    expect((request as { user?: { role?: string } }).user?.role).toBe('admin');
  });

  it('rejects a revoked staff session', async () => {
    const token = createSessionToken('13', 'admin@virtanis.test', 'super_admin', 'ses_revoked');
    const { prisma } = prismaMock({ staffSession: null });
    const guard = new AuthGuard(reflectorReturning(false), prisma as never);
    const request = { cookies: { virtanis_session: token } };

    await expect(guard.canActivate(httpContext(request))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a staff session whose account role is no longer a staff role', async () => {
    const token = createSessionToken('13', 'admin@virtanis.test', 'super_admin', 'ses_staff');
    const { prisma } = prismaMock({
      staffSession: { id: 'ses_staff', staffId: 13, expiresAt: null },
      staff: { id: 13, status: 'Active', role: 'customer', email: 'admin@virtanis.test' },
    });
    const guard = new AuthGuard(reflectorReturning(false), prisma as never);
    const request = { cookies: { virtanis_session: token } };

    await expect(guard.canActivate(httpContext(request))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects an inactive staff account', async () => {
    const token = createSessionToken('13', 'admin@virtanis.test', 'super_admin', 'ses_staff');
    const { prisma } = prismaMock({
      staffSession: { id: 'ses_staff', staffId: 13, expiresAt: null },
      staff: { id: 13, status: 'Suspended', role: 'super_admin' },
    });
    const guard = new AuthGuard(reflectorReturning(false), prisma as never);
    const request = { cookies: { virtanis_session: token } };

    await expect(guard.canActivate(httpContext(request))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});

describe('ProvisionController authorization boundaries', () => {
  function makeController(options: {
    staffSession?: Record<string, unknown> | null;
    staff?: Record<string, unknown> | null;
  } = {}) {
    const provision = { run: vi.fn(async () => ({ ok: true })) };
    const prisma = {
      orm: {
        StaffSession: {
          where: () => ({
            first: async () => options.staffSession ?? null,
            delete: async () => undefined,
          }),
        },
        StaffMember: {
          where: () => ({ first: async () => options.staff ?? null }),
        },
      },
    };
    const controller = new ProvisionController(provision as never, prisma as never);
    return { controller, provision };
  }

  const body = { orderId: 'VRT-1', planId: 'v-start' };

  it('rejects anonymous callers', async () => {
    const { controller } = makeController();
    await expect(controller.run(body, undefined, undefined)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects customer sessions', async () => {
    const { controller } = makeController();
    const token = createSessionToken('usr_1', 'customer@example.com', 'customer');
    await expect(controller.run(body, undefined, token)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects invalid internal secrets even when a session cookie is absent', async () => {
    const previous = process.env.PROVISION_INTERNAL_SECRET;
    process.env.PROVISION_INTERNAL_SECRET = 'internal-provision-secret';
    try {
      const { controller } = makeController();
      await expect(
        controller.run(body, 'wrong-internal-secret', undefined),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    } finally {
      if (previous === undefined) delete process.env.PROVISION_INTERNAL_SECRET;
      else process.env.PROVISION_INTERNAL_SECRET = previous;
    }
  });

  it('allows internal callers with the matching secret', async () => {
    const previous = process.env.PROVISION_INTERNAL_SECRET;
    process.env.PROVISION_INTERNAL_SECRET = 'internal-provision-secret';
    try {
      const { controller, provision } = makeController();
      await expect(
        controller.run(body, 'internal-provision-secret', undefined),
      ).resolves.toEqual({ ok: true });
      expect(provision.run).toHaveBeenCalledWith(body, null);
    } finally {
      if (previous === undefined) delete process.env.PROVISION_INTERNAL_SECRET;
      else process.env.PROVISION_INTERNAL_SECRET = previous;
    }
  });

  it('requires an active staff session when authenticated by cookie', async () => {
    const token = createSessionToken('13', 'admin@virtanis.test', 'admin', 'ses_staff');
    const { controller, provision } = makeController({
      staffSession: { id: 'ses_staff', staffId: 13, expiresAt: null },
      staff: { id: 13, status: 'Active', role: 'admin' },
    });

    await expect(controller.run(body, undefined, token)).resolves.toEqual({ ok: true });
    expect(provision.run).toHaveBeenCalledTimes(1);
  });

  it('rejects a revoked staff session cookie', async () => {
    const token = createSessionToken('13', 'admin@virtanis.test', 'admin', 'ses_revoked');
    const { controller } = makeController({ staffSession: null });
    await expect(controller.run(body, undefined, token)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});

describe('CronController secret enforcement', () => {
  it('rejects requests when CRON_SECRET is unset', () => {
    const previous = process.env.CRON_SECRET;
    delete process.env.CRON_SECRET;
    try {
      const cron = { runLifecycle: vi.fn(async () => ({ ok: true })) };
      const controller = new CronController(cron as never);
      expect(() => controller.lifecycle('Bearer anything')).toThrow(
        ForbiddenException,
      );
      expect(cron.runLifecycle).not.toHaveBeenCalled();
    } finally {
      if (previous !== undefined) process.env.CRON_SECRET = previous;
    }
  });

  it('accepts only the configured secret', async () => {
    const previous = process.env.CRON_SECRET;
    process.env.CRON_SECRET = 'cron-secret-at-least-16-chars';
    try {
      const cron = { runLifecycle: vi.fn(async () => ({ ok: true })) };
      const controller = new CronController(cron as never);

      expect(() => controller.lifecycle('Bearer wrong-secret')).toThrow(
        ForbiddenException,
      );
      await expect(
        controller.lifecycle('Bearer cron-secret-at-least-16-chars'),
      ).resolves.toEqual({ ok: true });
      await expect(
        controller.lifecycle('cron-secret-at-least-16-chars'),
      ).resolves.toEqual({ ok: true });
    } finally {
      if (previous === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = previous;
    }
  });
});
