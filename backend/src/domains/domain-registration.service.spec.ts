import { describe, expect, it, vi } from 'vitest';

import { DomainRegistrationService } from './domain-registration.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { IRegistrar } from '../lib/providers/registrar.interface.js';
import type { RegistrarAvailabilityResult } from '../lib/providers/registrar.interface.js';
import {
  DomainRenewalInput,
  DomainTransferInInput,
  DomainTransferOutInput,
} from './domain-registration.dto.js';

function makeRegistrar(result: RegistrarAvailabilityResult): IRegistrar {
  return {
    providerName: 'test-registrar',
    isConfigured: true,
    capabilities: {
      checkAvailability: true,
      register: true,
      renew: true,
      transfer: true,
      cancel: true,
      getInfo: true,
      setNameservers: true,
      supportsManualProcessing: true,
    },
    checkAvailability: vi.fn(async () => result),
    register: vi.fn(async () => ({
      accepted: true,
      registrarDomainId: 'reg-123',
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      nameservers: ['ns1.virtanis.net', 'ns2.virtanis.net'],
      registrarResponse: { status: 'ok' },
      error: null,
      manualProcessing: false,
    })),
    renew: vi.fn(async () => ({
      accepted: true,
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      error: null,
    })),
    transferIn: vi.fn(async () => ({
      accepted: true,
      registrarDomainId: 'reg-transfer-123',
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      registrarResponse: { status: 'transferred' },
      error: null,
      manualProcessing: false,
    })),
    cancel: vi.fn(async () => ({
      accepted: true,
      error: null,
    })),
  } as unknown as IRegistrar;
}

function makePrisma(domainRow: any = null): PrismaService {
  const tables: Record<string, any[]> = {
    Domain: domainRow ? [domainRow] : [],
  };
  return {
    orm: {
      Domain: {
        where: vi.fn((filter: any) => {
          const match = (r: any) =>
            Object.entries(filter).every(([k, v]) => r[k] === v);
          return {
            first: async () => tables.Domain.find(match) ?? null,
            all: async () => tables.Domain.filter(match),
            update: async (data: any) => {
              for (const r of tables.Domain.filter(match))
                Object.assign(r, data);
            },
          };
        }),
        create: vi.fn(async (data: any) => {
          const row = { id: tables.Domain.length + 1, ...data };
          tables.Domain.push(row);
          return row;
        }),
      } as any,
    },
  } as unknown as PrismaService;
}

function makeService(
  registrar: IRegistrar,
  domainRow: any = null,
): DomainRegistrationService {
  const queueProducer = {
    enqueueEmail: vi.fn(async () => undefined),
  } as any;
  const registrarSelection = {
    selectRegistrar: vi.fn(async () => ({ id: 1, name: 'test-registrar' })),
  } as any;
  const prisma = makePrisma(domainRow);
  return new DomainRegistrationService(prisma, registrar, registrarSelection, queueProducer);
}

const baseDomainRow = {
  id: 1,
  userId: 7,
  name: 'example',
  tld: '.com',
  registrar: 'test-registrar',
  registrarDomainId: 'reg-123',
  registeredAt: new Date(),
  expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
  autoRenew: true,
  transferLock: false,
  status: 'Active',
  renewalPriceDzd: '2500',
  currency: 'DZD',
  nameservers: ['ns1.virtanis.net', 'ns2.virtanis.net'],
  usingVirtanisNs: true,
  contacts: {
    registrantName: 'Test User',
    registrantEmail: 'test@example.com',
    registrantPhone: '+1234567890',
    organization: '',
    adminEmail: 'test@example.com',
    techEmail: 'test@example.com',
  },
  registrarResponse: null,
  manualProcessing: false,
  documentsRequired: null,
  documentsSubmitted: false,
  idempotencyKey: null,
  transferAuthCode: null,
  transferStatus: null,
  transferRequestedAt: null,
  cancelledAt: null,
  cancellationReason: null,
  isDemo: false,
};

describe('DomainRegistrationService transfer/renew', () => {
  it('transferIn creates a pending domain and submits to registrar', async () => {
    const registrar = makeRegistrar({
      domain: 'transfer-example.com',
      tld: '.com',
      available: true,
      status: 'available',
      manualProcessing: false,
      registrarReference: null,
      error: null,
    });
    const service = makeService(registrar);

    const input: DomainTransferInInput = {
      domain: 'transfer-example.com',
      authCode: 'auth123',
      registrantName: 'New Owner',
      registrantEmail: 'new@example.com',
    };

    const result = await service.transferIn('7', input, '127.0.0.1');

    expect(result.status).toBe('Active');
    expect(result.registrarDomainId).toBe('reg-transfer-123');
    expect(result.manualProcessing).toBe(false);
    expect(registrar.transferIn).toHaveBeenCalledWith(1, {
      domain: 'transfer-example.com',
      authCode: 'auth123',
      registrantName: 'New Owner',
      registrantEmail: 'new@example.com',
    });
  });

  it('transferIn rejects unsupported TLD', async () => {
    const registrar = makeRegistrar({
      domain: 'test.xyz',
      tld: '.xyz',
      available: true,
      status: 'available',
      manualProcessing: false,
      registrarReference: null,
      error: null,
    });
    const service = makeService(registrar);

    const input: DomainTransferInInput = {
      domain: 'test.xyz',
      authCode: 'auth123',
      registrantName: 'New Owner',
      registrantEmail: 'new@example.com',
    };

    await expect(service.transferIn('7', input, '127.0.0.1')).rejects.toThrow(
      'TLD .xyz is not supported',
    );
  });

  it('transferIn rejects duplicate domain', async () => {
    const registrar = makeRegistrar({
      domain: 'existing.com',
      tld: '.com',
      available: true,
      status: 'available',
      manualProcessing: false,
      registrarReference: null,
      error: null,
    });
    const service = makeService(registrar, { ...baseDomainRow });

    const input: DomainTransferInInput = {
      domain: 'example.com',
      authCode: 'auth123',
      registrantName: 'New Owner',
      registrantEmail: 'new@example.com',
    };

    await expect(service.transferIn('7', input, '127.0.0.1')).rejects.toThrow(
      'already registered',
    );
  });

  it('transferOut requires active domain and no transfer lock', async () => {
    const registrar = makeRegistrar({
      domain: 'example.com',
      tld: '.com',
      available: true,
      status: 'available',
      manualProcessing: false,
      registrarReference: null,
      error: null,
    });
    const service = makeService(registrar, { ...baseDomainRow });

    const input: DomainTransferOutInput = {
      domainId: '1',
      authCode: '',
    };

    const result = await service.transferOut('7', input, '127.0.0.1');

    expect(result.status).toBe('Pending');
    expect(result.authCode).toBeTruthy();
    expect(result.authCode).toMatch(/^auth_[0-9a-f]{16}$/);
  });

  it('transferOut rejects non-active domain', async () => {
    const lockedRow = { ...baseDomainRow, status: 'Expired', transferLock: true };
    const registrar = makeRegistrar({
      domain: 'example.com',
      tld: '.com',
      available: true,
      status: 'available',
      manualProcessing: false,
      registrarReference: null,
      error: null,
    });
    const service = makeService(registrar, lockedRow);

    const input: DomainTransferOutInput = {
      domainId: '1',
      authCode: '',
    };

    await expect(service.transferOut('7', input, '127.0.0.1')).rejects.toThrow(
      'Cannot transfer out',
    );
  });

  it('transferOut rejects locked domain', async () => {
    const lockedRow = { ...baseDomainRow, transferLock: true };
    const registrar = makeRegistrar({
      domain: 'example.com',
      tld: '.com',
      available: true,
      status: 'available',
      manualProcessing: false,
      registrarReference: null,
      error: null,
    });
    const service = makeService(registrar, lockedRow);

    const input: DomainTransferOutInput = {
      domainId: '1',
      authCode: '',
    };

    await expect(service.transferOut('7', input, '127.0.0.1')).rejects.toThrow(
      'Domain is locked',
    );
  });

  it('renew extends expiration date', async () => {
    const registrar = makeRegistrar({
      domain: 'example.com',
      tld: '.com',
      available: true,
      status: 'available',
      manualProcessing: false,
      registrarReference: null,
      error: null,
    });
    const service = makeService(registrar, { ...baseDomainRow });

    const input: DomainRenewalInput = {
      domainId: '1',
      years: 2,
    };

    const result = await service.renew('7', input, '127.0.0.1');

    expect(result.status).toBe('Active');
    expect(result.expiresAt).toBeInstanceOf(Date);
    expect(registrar.renew).toHaveBeenCalledWith(1, {
      registrarDomainId: 'reg-123',
      domain: 'example.com',
      years: 2,
    });
  });

  it('renew rejects non-active domain', async () => {
    const pendingRow = { ...baseDomainRow, status: 'Pending' };
    const registrar = makeRegistrar({
      domain: 'example.com',
      tld: '.com',
      available: true,
      status: 'available',
      manualProcessing: false,
      registrarReference: null,
      error: null,
    });
    const service = makeService(registrar, pendingRow);

    const input: DomainRenewalInput = {
      domainId: '1',
      years: 1,
    };

    await expect(service.renew('7', input, '127.0.0.1')).rejects.toThrow(
      'Cannot renew a domain with status Pending',
    );
  });
});
