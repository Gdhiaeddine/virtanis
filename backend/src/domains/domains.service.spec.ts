import { describe, expect, it, vi } from 'vitest';

import * as domainCheck from '../lib/domain-check.js';
import { DomainsService } from './domains.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { IRegistrar } from '../lib/providers/registrar.interface.js';
import type { RegistrarAvailabilityResult } from '../lib/providers/registrar.interface.js';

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
    register: vi.fn(),
    renew: vi.fn(),
    transferIn: vi.fn(),
    cancel: vi.fn(),
    getInfo: vi.fn(),
    setNameservers: vi.fn(),
  } as unknown as IRegistrar;
}

function makePrisma(): PrismaService {
  return {
    orm: {} as any,
  } as unknown as PrismaService;
}

describe('DomainsService.check with registrar', () => {
  it('uses registrar-confirmed check when registrar is provided', async () => {
    const registrar = makeRegistrar({
      domain: 'example.com',
      tld: '.com',
      available: true,
      status: 'available',
      manualProcessing: false,
      registrarReference: null,
      error: null,
    });

    const service = new DomainsService(makePrisma());
    const result = await service.check('example.com', '', {
      registrar,
      providerId: 1,
    });

    expect(result.primary.verificationLevel).toBe('registrar_confirmed');
    expect(result.primary.method).toBe('registrar');
    expect(result.primary.available).toBe(true);
    expect(result.primary.status).toBe('available');
    expect(registrar.checkAvailability).toHaveBeenCalledWith(1, 'example.com');
  });

  it('falls back to DNS/RDAP when no registrar is provided', async () => {
    const spy = vi
      .spyOn(domainCheck, 'checkSingleDomain')
      .mockImplementation(async (domain: string) => ({
        domain,
        tld: domain.slice(domain.lastIndexOf('.')),
        priceDzd: 2500,
        available: true,
        status: 'available',
        method: 'dns',
        verificationLevel: 'dns_only',
        manualProcessing: false,
      }));

    try {
      const service = new DomainsService(makePrisma());
      const result = await service.check('nonexistent-xyz12345.test', '');

      // Without registrar, uses DNS/RDAP only -> dns_only verification level
      expect(spy).toHaveBeenCalled();
      expect(result.primary.verificationLevel).toBe('dns_only');
      expect(result.primary.method).toBe('dns');
    } finally {
      spy.mockRestore();
    }
  });

  it('returns manual_processing for .dz-style domains via registrar', async () => {
    const registrar = makeRegistrar({
      domain: 'example.dz',
      tld: '.dz',
      available: null,
      status: 'manual_processing',
      manualProcessing: true,
      documentsRequired: ['CNIP', 'proof of address'],
      registrarReference: null,
      error: null,
    });

    const service = new DomainsService(makePrisma());
    const result = await service.check('example.dz', '', {
      registrar,
      providerId: 1,
    });

    expect(result.primary.status).toBe('manual_processing');
    expect(result.primary.manualProcessing).toBe(true);
    expect(result.primary.documentsRequired).toEqual([
      'CNIP',
      'proof of address',
    ]);
    expect(result.primary.available).toBe(null);
  });
});
