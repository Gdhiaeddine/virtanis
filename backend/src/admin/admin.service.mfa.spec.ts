import crypto from 'node:crypto';
import { HttpException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { getAuthSecret } from '../auth/session.js';
import { encryptTotpSecret, generateTotpSecret } from '../auth/totp.js';
import { AdminService } from './admin.service.js';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decodeBase32(input: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of input.toUpperCase().replace(/[^A-Z2-7]/g, '')) {
    value = (value << 5) | BASE32_ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function totpCodeFor(secret: string): string {
  const step = Math.floor(Date.now() / 1000 / 30);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac('sha1', decodeBase32(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

function makeSnapshot(overrides: Record<string, unknown> = {}) {
  return {
    currentAdmin: {
      id: '13',
      name: 'Admin',
      email: 'admin@virtanis.net',
      role: 'super_admin',
      roleLabel: 'Super Administrator',
    },
    customers: [{ id: 'CUST-1', internalNotes: [] as string[] }],
    groups: [],
    services: [],
    domains: [],
    vps: [],
    emails: [],
    sslCerts: [],
    backups: [],
    orders: [],
    invoices: [],
    verifications: [],
    transactions: [],
    refunds: [{ id: 'REF-1', status: 'Pending' }],
    products: [],
    coupons: [],
    providers: [],
    servers: [],
    provisioningJobs: [],
    dnsZones: [],
    tickets: [],
    departments: [],
    articles: [],
    tasks: [],
    templates: [],
    staff: [],
    auditLogs: [] as unknown[],
    integrations: [],
    settings: {
      companyName: 'Virtanis Hosting SARL',
      websiteUrl: 'https://virtanis.net',
      supportEmail: 'support@virtanis.net',
      businessAddress: 'Algiers, Algeria',
      defaultLanguage: 'EN',
      currency: 'DZD',
      dateFormat: 'YYYY-MM-DD',
      timeZone: 'Africa/Algiers (UTC+1)',
      invoicePrefix: 'INV-2026-',
      gracePeriodDays: 7,
      requireAdminMfa: true,
      sessionTimeoutHours: 12,
      maintenanceMode: false,
      maintenanceMessage: '',
      backupSchedule: 'Daily 03:00 UTC',
      backupRetentionDays: 30,
    },
    ...overrides,
  };
}

function makeService(options: {
  snapshot?: ReturnType<typeof makeSnapshot>;
  staff?: Record<string, unknown> | null;
} = {}) {
  const snapshot = options.snapshot ?? makeSnapshot();
  const staff = options.staff === undefined
    ? {
        id: 13,
        email: 'admin@virtanis.net',
        name: 'Admin',
        role: 'super_admin',
        status: 'Active',
        totpSecretEncrypted: null as string | null,
      }
    : options.staff;
  const saveSnapshot = vi.fn(async () => {});
  const repository = {
    getSnapshot: vi.fn(async () => snapshot),
    saveSnapshot,
  };
  const staffFirst = vi.fn(async () => staff);
  const where = vi.fn(() => ({ first: staffFirst }));
  const prisma = { orm: { StaffMember: { where } } };
  const service = new AdminService(
    repository as never,
    {} as never,
    prisma as never,
  );
  return { service, snapshot, saveSnapshot, staffFirst, where };
}

const session = {
  userId: '13',
  email: 'admin@virtanis.net',
  role: 'super_admin' as const,
  sessionId: 'ses_test',
  exp: Math.floor(Date.now() / 1000) + 3600,
};

async function expectHttpError(promise: Promise<unknown>) {
  const error = await promise.then(
    () => {
      throw new Error('Expected action to be rejected');
    },
    (err: unknown) => err,
  );
  expect(error).toBeInstanceOf(HttpException);
  return error as HttpException;
}

describe('AdminService MFA step-up for sensitive actions', () => {
  const secret = generateTotpSecret();
  const encryptedSecret = encryptTotpSecret(secret, getAuthSecret());

  it('rejects a sensitive action without a TOTP code with mfa_required', async () => {
    const { service, snapshot, saveSnapshot } = makeService({
      staff: {
        id: 13,
        email: 'admin@virtanis.net',
        status: 'Active',
        totpSecretEncrypted: encryptedSecret,
      },
    });

    const error = await expectHttpError(
      service.executeAction(session, {
        action: 'refund.process',
        refundId: 'REF-1',
        status: 'Processed',
      }),
    );

    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toMatchObject({
      error: 'mfa_required',
      requiresMfa: true,
    });
    expect(snapshot.refunds[0].status).toBe('Pending');
    // Denied MFA attempt is recorded in the audit log.
    expect(snapshot.auditLogs[0]).toMatchObject({
      action: 'refund.process',
      resource: 'MFA Step-Up',
      result: 'Denied',
    });
    expect(saveSnapshot).toHaveBeenCalledTimes(1);
  });

  it('rejects an invalid TOTP code with invalid_mfa_code', async () => {
    const { service, snapshot } = makeService({
      staff: {
        id: 13,
        email: 'admin@virtanis.net',
        status: 'Active',
        totpSecretEncrypted: encryptedSecret,
      },
    });
    const valid = totpCodeFor(secret);
    const invalid = String((Number(valid) + 1) % 1_000_000).padStart(6, '0');

    const error = await expectHttpError(
      service.executeAction(session, {
        action: 'refund.process',
        refundId: 'REF-1',
        status: 'Processed',
        totpCode: invalid,
      }),
    );

    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toMatchObject({
      error: 'invalid_mfa_code',
      requiresMfa: true,
    });
    expect(snapshot.refunds[0].status).toBe('Pending');
  });

  it('requires MFA enrollment before a sensitive action when no secret is configured', async () => {
    const { service, snapshot } = makeService({
      staff: {
        id: 13,
        email: 'admin@virtanis.net',
        status: 'Active',
        totpSecretEncrypted: null,
      },
    });

    const error = await expectHttpError(
      service.executeAction(session, {
        action: 'payment.approve',
        verificationId: 'VER-1',
      }),
    );

    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toMatchObject({
      error: 'mfa_setup_required',
      requiresMfaSetup: true,
    });
    expect(snapshot.auditLogs[0]).toMatchObject({
      resource: 'MFA Step-Up',
      result: 'Denied',
    });
  });

  it('executes a sensitive action when the TOTP code is valid', async () => {
    const { service, snapshot, saveSnapshot } = makeService({
      staff: {
        id: 13,
        email: 'admin@virtanis.net',
        status: 'Active',
        totpSecretEncrypted: encryptedSecret,
      },
    });

    const result = await service.executeAction(session, {
      action: 'refund.process',
      refundId: 'REF-1',
      status: 'Processed',
      totpCode: totpCodeFor(secret),
    });

    expect(result).toMatchObject({
      ok: true,
      message: 'Refund REF-1 updated to Processed',
    });
    expect(snapshot.refunds[0].status).toBe('Processed');
    expect(saveSnapshot).toHaveBeenCalledTimes(1);
  });

  it('does not require step-up MFA for non-sensitive actions', async () => {
    const { service, where } = makeService();

    const result = await service.executeAction(session, {
      action: 'customer.addNote',
      customerId: 'CUST-1',
      note: 'Called customer',
    });

    expect(result).toMatchObject({ ok: true, message: 'Internal note saved' });
    expect(where).not.toHaveBeenCalled();
  });

  it('skips step-up MFA when admin MFA requirement is disabled', async () => {
    const snapshot = makeSnapshot();
    snapshot.settings.requireAdminMfa = false;
    const { service, where } = makeService({ snapshot });

    const result = await service.executeAction(session, {
      action: 'refund.process',
      refundId: 'REF-1',
      status: 'Processed',
    });

    expect(result).toMatchObject({ ok: true });
    expect(snapshot.refunds[0].status).toBe('Processed');
    expect(where).not.toHaveBeenCalled();
  });

  it('enforces RBAC before MFA so unauthorized roles get a permission error', async () => {
    const { service } = makeService();

    const error = await expectHttpError(
      service.executeAction(
        { ...session, role: 'support_agent' },
        { action: 'refund.process', refundId: 'REF-1', status: 'Processed' },
      ),
    );

    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toMatchObject({
      message: 'Insufficient role permissions for this operation.',
    });
  });
});

describe('AdminService staff.create privilege boundaries', () => {
  function makeMfaFreeService() {
    const snapshot = makeSnapshot();
    snapshot.settings.requireAdminMfa = false;
    return { snapshot, ...makeService({ snapshot }) };
  }

  it('prevents an admin from creating a super_admin account', async () => {
    const { service, snapshot } = makeMfaFreeService();

    const error = await expectHttpError(
      service.executeAction(
        { ...session, role: 'admin' },
        {
          action: 'staff.create',
          name: 'New Owner',
          email: 'owner@virtanis.test',
          role: 'super_admin',
          roleLabel: 'Super Administrator',
        },
      ),
    );

    expect(error.getStatus()).toBe(400);
    expect(snapshot.staff).toHaveLength(0);
  });

  it('rejects non-staff roles on staff.create', async () => {
    const { service, snapshot } = makeMfaFreeService();

    const error = await expectHttpError(
      service.executeAction(
        { ...session, role: 'super_admin' },
        {
          action: 'staff.create',
          name: 'Customer Account',
          email: 'customer@virtanis.test',
          role: 'customer',
          roleLabel: 'Customer',
        },
      ),
    );

    expect(error.getStatus()).toBe(400);
    expect(snapshot.staff).toHaveLength(0);
  });

  it('creates staff with a canonical server-side role label', async () => {
    const { service, snapshot } = makeMfaFreeService();

    const result = await service.executeAction(
      { ...session, role: 'admin' },
      {
        action: 'staff.create',
        name: 'Support Staff',
        email: 'support@virtanis.test',
        role: 'tech_support',
        roleLabel: 'Spoofed Label',
      },
    );

    expect(result).toMatchObject({ ok: true });
    expect(snapshot.staff).toHaveLength(1);
    expect(snapshot.staff[0]).toMatchObject({
      email: 'support@virtanis.test',
      role: 'tech_support',
      roleLabel: 'Technical Support',
    });
  });

  it('applies the canonical role label in the audit entry', async () => {
    const { service, snapshot } = makeMfaFreeService();

    await service.executeAction(
      { ...session, role: 'admin' },
      {
        action: 'staff.create',
        name: 'Support Staff',
        email: 'support@virtanis.test',
        role: 'tech_support',
        roleLabel: 'Spoofed Label',
      },
    );

    expect(snapshot.auditLogs[0]).toMatchObject({
      details: { role: 'tech_support', roleLabel: 'Technical Support' },
    });
  });
});
