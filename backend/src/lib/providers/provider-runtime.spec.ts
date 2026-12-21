import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ProviderCredentialService } from './provider-credential.service.js';
import { ProviderRuntimeService } from './provider-runtime.service.js';

function providerRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    name: 'Plus',
    type: 'Web Hosting Panel',
    location: 'Algiers',
    website: '',
    endpoint: 'https://whm.example.com',
    authMethod: 'WHM API Token',
    maskedSecret: 'whm_********',
    providerKind: 'plus_datacenter',
    defaultServer: null,
    defaultPackage: null,
    maintenanceMode: false,
    capabilities: {},
    connectionStatus: 'Offline',
    apiStatus: 'Degraded',
    activeServices: 0,
    lastSync: null,
    externalId: 'PRV-PLUS',
    updatedAt: new Date(),
    ...overrides,
  };
}

function makePrisma(overrides: Record<string, unknown> = {}) {
  const base = {
    orm: {
      HostingProvider: {
        where: vi.fn(() => ({ first: vi.fn(), all: vi.fn() })),
        update: vi.fn(),
      },
      HostingService: { where: vi.fn(() => ({ first: vi.fn() })) },
      ServiceEvent: { create: vi.fn() },
      ServiceUsage: { where: vi.fn(() => ({ first: vi.fn(), create: vi.fn() })) },
      BackupRestoreRequest: {
        where: vi.fn(() => ({ first: vi.fn(), update: vi.fn() })),
        create: vi.fn(),
      },
      ProviderSsoTicket: { where: vi.fn(() => ({ first: vi.fn() })), update: vi.fn(), create: vi.fn() },
      ProviderOperation: { where: vi.fn(() => ({ first: vi.fn(), update: vi.fn() })), create: vi.fn() },
    },
    db: { transaction: vi.fn(async (fn: any) => fn({ orm: base.orm })) },
    transaction: vi.fn(async (fn: any) => fn({ orm: base.orm })),
    onModuleDestroy: vi.fn(),
    ...overrides,
  };
  return base as unknown as PrismaService;
}

function makeCredentialService(overrides: Record<string, unknown> = {}) {
  return {
    upsert: vi.fn(),
    getAllDecrypted: vi.fn(),
    ...overrides,
  } as unknown as ProviderCredentialService;
}

describe('ProviderRuntimeService', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('saves provider configuration with HTTPS validation and masked secret', async () => {
    const prisma = makePrisma();
    const creds = makeCredentialService();
    const runtime = new ProviderRuntimeService(prisma, creds);

    const row = providerRow();
    const whereResult = { first: vi.fn(), all: vi.fn(), update: vi.fn() };
    (prisma.orm.HostingProvider.where as any).mockReturnValue(whereResult);
    whereResult.first.mockResolvedValue(row);
    const updated = { ...row, externalId: 'PRV-PLUS' };
    whereResult.update.mockResolvedValue(updated);

    const result = await runtime.saveConfiguration({
      providerId: 1,
      name: 'Plus',
      hostname: 'https://whm.example.com',
      apiUsername: 'reseller',
      apiToken: 'SECRET_TOKEN_123',
      defaultServer: 'whm.example.com',
      defaultPackage: 'virtanis_v_start',
      maintenanceMode: false,
      capabilities: { whm: true, backupRestore: true },
      providerKind: 'plus_datacenter',
    });

    expect(result).toMatchObject({
      name: 'Plus',
      providerKind: 'plus_datacenter',
      maskedSecret: 'whm_********',
    });
    expect(result.id).toBe('PRV-PLUS');
    const updateInput = whereResult.update.mock.calls[0][0];
    expect(updateInput.endpoint).toBe('https://whm.example.com:2087');
    expect(updateInput.defaultServer).toBe('whm.example.com');
    expect(updateInput.defaultPackage).toBe('virtanis_v_start');
    expect(updateInput.apiStatus).toBeUndefined();
    expect(creds.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'whm_api_token', value: 'SECRET_TOKEN_123' }),
    );
    expect(creds.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'whm_api_username', value: 'reseller' }),
    );
  });

  it('rejects non-HTTPS endpoints', async () => {
    const prisma = makePrisma();
    const creds = makeCredentialService();
    const runtime = new ProviderRuntimeService(prisma, creds);

    const whereResult = { first: vi.fn(), all: vi.fn() };
    (prisma.orm.HostingProvider.where as any).mockReturnValue(whereResult);
    whereResult.first.mockResolvedValue(providerRow());

    await expect(
      runtime.saveConfiguration({
        providerId: 1,
        hostname: 'http://whm.example.com',
      }),
    ).rejects.toThrow(/HTTPS/);

    await expect(
      runtime.saveConfiguration({
        providerId: 1,
        hostname: 'https://user:pass@whm.example.com',
      }),
    ).rejects.toThrow(/embedded credentials/);
  });

  it('keeps an explicit WHM port and defaults a bare hostname to 2087', async () => {
    const prisma = makePrisma();
    const creds = makeCredentialService();
    const runtime = new ProviderRuntimeService(prisma, creds);
    const row = providerRow();
    const whereResult = { first: vi.fn(), all: vi.fn(), update: vi.fn() };
    (prisma.orm.HostingProvider.where as any).mockReturnValue(whereResult);
    whereResult.first.mockResolvedValue(row);
    whereResult.update.mockImplementation(async (input: any) => ({ ...row, ...input }));

    await runtime.saveConfiguration({
      providerId: 1,
      hostname: 'whm.example.com:8443',
      providerKind: 'plus_datacenter',
    });
    expect(whereResult.update.mock.calls[0][0].endpoint).toBe('https://whm.example.com:8443');

    await runtime.saveConfiguration({
      providerId: 1,
      hostname: 'whm.example.com',
      providerKind: 'plus_datacenter',
    });
    expect(whereResult.update.mock.calls[1][0].endpoint).toBe('https://whm.example.com:2087');
  });

  it('exposes provider credential fetches only through the credential service', async () => {
    const prisma = makePrisma();
    const creds = makeCredentialService({
      getAllDecrypted: vi.fn().mockResolvedValue({
        whm_api_url: 'https://whm.example.com',
        whm_api_username: 'reseller',
        whm_api_token: 'TOKEN',
      }),
    });
    const runtime = new ProviderRuntimeService(prisma, creds);

    const whereResult = { first: vi.fn(), all: vi.fn() };
    (prisma.orm.HostingProvider.where as any).mockReturnValue(whereResult);
    whereResult.first.mockResolvedValue(providerRow());

    await expect(runtime.isPlusProvider(1)).resolves.toBe(true);
    expect(creds.getAllDecrypted).not.toHaveBeenCalled();
  });
});
