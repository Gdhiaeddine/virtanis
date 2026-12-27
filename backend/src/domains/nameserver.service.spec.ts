import { describe, expect, it, vi } from 'vitest';
import dns from 'node:dns/promises';

import { NameserverService } from './nameserver.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { IRegistrar } from '../lib/providers/registrar.interface.js';

type Row = Record<string, any>;

interface Table {
  rows: Row[];
  where(filter: Row): {
    first(): Promise<Row | null>;
    all(): Promise<Row[]>;
    update(data: Row): Promise<void>;
    create(data: Row): Promise<Row>;
  };
}

function makeTable(seed: Row[] = []): Table {
  let seq = seed.length;
  return {
    rows: seed,
    where(filter) {
      const match = (row: Row) =>
        Object.entries(filter).every(([k, v]) => row[k] === v);
      return {
        first: async () => seed.find(match) ?? null,
        all: async () => seed.filter(match),
        update: async (data) => {
          for (const row of seed.filter(match)) Object.assign(row, data);
        },
      };
    },
    create: async (data) => {
      const row = { id: ++seq, ...data };
      seed.push(row);
      return row;
    },
  };
}

function makeRegistrar(): IRegistrar {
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
      supportsManualProcessing: false,
    },
    checkAvailability: vi.fn(),
    register: vi.fn(),
    renew: vi.fn(),
    transferIn: vi.fn(),
    cancel: vi.fn(),
    getInfo: vi.fn(),
    setNameservers: vi.fn(async () => ({ accepted: true, error: null })),
  } as unknown as IRegistrar;
}

function makeService(glueRows: Row[] = []) {
  const tables: Record<string, Table> = {
    NameserverGlue: makeTable(glueRows),
  };
  const prisma = {
    orm: tables,
  } as unknown as PrismaService;

  const registrar = makeRegistrar();
  const registrarSelection = {
    selectRegistrar: vi.fn(async () => ({ id: 1, name: 'test-registrar' })),
  } as any;

  const service = new NameserverService(prisma, registrar, registrarSelection);

  return { service, registrar, registrarSelection, prisma, tables };
}

describe('NameserverService', () => {
  it('getVirtanisNameservers returns the two private nameservers', () => {
    const { service } = makeService();
    expect(service.getVirtanisNameservers()).toEqual([
      'ns1.virtanis.net',
      'ns2.virtanis.net',
    ]);
  });

  it('isNameserverSupported returns supported when registrar has capability', async () => {
    const { service } = makeService();
    const result = await service.isNameserverSupported();
    expect(result.supported).toBe(true);
    expect(result.registrarName).toBe('test-registrar');
    expect(result.reason).toBeNull();
  });

  it('configurePrivateNameservers creates glue records and verifies resolution', async () => {
    const { service, tables, registrar } = makeService();

    // Mock DNS resolution to return different IPs for each nameserver
    vi.spyOn(dns, 'resolve4').mockImplementation(async (hostname: string) => {
      if (hostname.includes('ns1')) {
        return ['192.0.2.10'];
      }
      return ['192.0.2.11'];
    });

    const result = await service.configurePrivateNameservers();

    expect(result.supported).toBe(true);
    expect(result.nameservers).toEqual(['ns1.virtanis.net', 'ns2.virtanis.net']);
    expect(result.glueRecords).toHaveLength(2);
    expect(result.resolution).toHaveLength(2);
    expect(result.redundancy.redundant).toBe(true);

    const glueRows = tables.NameserverGlue.rows;
    expect(glueRows).toHaveLength(2);
    expect(glueRows[0].hostname).toBe('ns1.virtanis.net');
    expect(glueRows[0].verificationStatus).toBe('verified');

    expect(registrar.setNameservers).toHaveBeenCalledWith(1, {
      registrarDomainId: '',
      domain: 'virtanis.net',
      nameservers: ['ns1.virtanis.net', 'ns2.virtanis.net'],
    });
  });

  it('configurePrivateNameservers handles DNS resolution failure gracefully', async () => {
    const { service, tables } = makeService();

    vi.spyOn(dns, 'resolve4').mockRejectedValue(new Error('NXDOMAIN'));

    const result = await service.configurePrivateNameservers();

    expect(result.supported).toBe(true);
    expect(result.redundancy.redundant).toBe(false);
    expect(result.message).toContain('verification incomplete');

    const glueRows = tables.NameserverGlue.rows;
    expect(glueRows[0].verificationStatus).toBe('failed');
  });

  it('verifyNameserverResolution returns resolution results', async () => {
    const { service } = makeService();
    vi.spyOn(dns, 'resolve4').mockResolvedValue(['192.0.2.10']);

    const results = await service.verifyNameserverResolution([
      'ns1.virtanis.net',
      'ns2.virtanis.net',
    ]);

    expect(results).toHaveLength(2);
    expect(results[0].nameserver).toBe('ns1.virtanis.net');
    expect(results[0].resolved).toBe(true);
    expect(results[0].ipAddresses).toContain('192.0.2.10');
  });

  it('getGlueRecords returns stored records', async () => {
    const { service, tables } = makeService([
      {
        id: 1,
        registrarId: 1,
        hostname: 'ns1.virtanis.net',
        ipAddress: '192.0.2.10',
        isActive: true,
        verificationStatus: 'verified',
        verifiedAt: new Date(),
        lastVerificationError: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const result = await service.getGlueRecords();

    expect(result.registrarName).toBe('test-registrar');
    expect(result.records).toHaveLength(1);
    expect(result.records[0].hostname).toBe('ns1.virtanis.net');
    expect(result.records[0].verificationStatus).toBe('verified');
  });

  it('checkNameserverRedundancy detects redundant configuration', () => {
    const { service } = makeService();

    const result = service['checkNameserverRedundancy']([
      {
        nameserver: 'ns1.virtanis.net',
        resolved: true,
        ipAddresses: ['192.0.2.10'],
        error: null,
      },
      {
        nameserver: 'ns2.virtanis.net',
        resolved: true,
        ipAddresses: ['192.0.2.11'],
        error: null,
      },
    ]);

    expect(result.redundant).toBe(true);
    expect(result.details.length).toBeGreaterThan(0);
  });

  it('checkNameserverRedundancy detects non-redundant configuration', () => {
    const { service } = makeService();

    const result = service['checkNameserverRedundancy']([
      {
        nameserver: 'ns1.virtanis.net',
        resolved: true,
        ipAddresses: ['192.0.2.10'],
        error: null,
      },
      {
        nameserver: 'ns2.virtanis.net',
        resolved: false,
        ipAddresses: [],
        error: 'NXDOMAIN',
      },
    ]);

    expect(result.redundant).toBe(false);
  });
});
