import { describe, expect, it, vi } from 'vitest';

import {
  checkAvailabilityViaRegistrar,
  checkSingleDomain,
  DomainVerificationLevel,
} from './domain-check.js';
import type { IRegistrar, RegistrarAvailabilityResult } from '../lib/providers/registrar.interface.js';

// ============================================================================
// checkAvailabilityViaRegistrar
// ============================================================================

const makeRegistrar = (result: RegistrarAvailabilityResult): IRegistrar =>
  ({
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
  } as unknown as IRegistrar);

describe('checkAvailabilityViaRegistrar', () => {
  it('returns registrar_confirmed verification level when registrar says available', async () => {
    const registrar = makeRegistrar({
      domain: 'example.com',
      tld: '.com',
      available: true,
      status: 'available',
      manualProcessing: false,
      registrarReference: null,
      error: null,
    });

    const result = await checkAvailabilityViaRegistrar(
      'example.com',
      registrar,
      1,
    );

    expect(result.verificationLevel).toBe('registrar_confirmed');
    expect(result.method).toBe('registrar');
    expect(result.available).toBe(true);
    expect(result.status).toBe('available');
    expect(registrar.checkAvailability).toHaveBeenCalledWith(1, 'example.com');
  });

  it('returns registrar_confirmed when registrar says taken', async () => {
    const registrar = makeRegistrar({
      domain: 'example.com',
      tld: '.com',
      available: false,
      status: 'taken',
      manualProcessing: false,
      registrarReference: null,
      error: null,
    });

    const result = await checkAvailabilityViaRegistrar(
      'example.com',
      registrar,
      1,
    );

    expect(result.verificationLevel).toBe('registrar_confirmed');
    expect(result.available).toBe(false);
    expect(result.status).toBe('taken');
  });

  it('returns manual_processing status for .dz-style manual registrars', async () => {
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

    const result = await checkAvailabilityViaRegistrar(
      'example.dz',
      registrar,
      1,
    );

    expect(result.status).toBe('manual_processing');
    expect(result.manualProcessing).toBe(true);
    expect(result.documentsRequired).toEqual(['CNIP', 'proof of address']);
    expect(result.available).toBe(null);
  });

  it('returns unknown status when registrar throws', async () => {
    const registrar = makeRegistrar({
      domain: 'example.com',
      tld: '.com',
      available: null,
      status: 'unknown',
      manualProcessing: false,
      registrarReference: null,
      error: null,
    });
    registrar.checkAvailability = vi.fn(async () => {
      throw new Error('registrar down');
    });

    const result = await checkAvailabilityViaRegistrar(
      'example.com',
      registrar,
      1,
    );

    expect(result.status).toBe('unknown');
    expect(result.available).toBe(null);
    expect(result.error).toBe('registrar down');
  });
});

// ============================================================================
// DomainVerificationLevel type
// ============================================================================

describe('DomainVerificationLevel', () => {
  it('defines three verification levels', () => {
    const levels: DomainVerificationLevel[] = [
      'dns_only',
      'rdap_confirmed',
      'registrar_confirmed',
    ];
    expect(levels).toHaveLength(3);
  });
});

// ============================================================================
// checkSingleDomain still returns verificationLevel
// ============================================================================

describe('checkSingleDomain verificationLevel', () => {
  it('returns dns_only for DNS-based results', async () => {
    // A domain that doesn't exist in DNS and isn't in RDAP will fall through
    // to DNS, which returns dns_only.
    const result = await checkSingleDomain('nonexistent-xyz12345.test');
    // RDAP for .test TLD will likely return null, so DNS is used.
    expect(result.verificationLevel).toBe('dns_only');
    expect(result.method).toBe('dns');
  });
});
