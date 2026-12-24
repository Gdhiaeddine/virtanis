import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ProviderOperationService } from '../../lib/providers/provider-operation.service.js';
import { ProviderRuntimeService } from '../../lib/providers/provider-runtime.service.js';
import { HostingAdminService } from './hosting-admin.service.js';

function providerRow(id: number, kind = 'plus_datacenter') {
  return {
    id,
    name: 'Plus Datacenter',
    type: 'Web Hosting Panel',
    location: 'Algiers',
    website: '',
    endpoint: 'https://whm.example.com',
    authMethod: 'WHM API Token',
    maskedSecret: 'whm_********',
    providerKind: kind,
    defaultServer: null,
    defaultPackage: null,
    maintenanceMode: false,
    capabilities: {},
    connectionStatus: 'Online',
    apiStatus: 'Healthy',
    activeServices: 0,
    lastSync: null,
    updatedAt: new Date(),
    externalId: 'PRV-PLUS',
  };
}

function hostingServiceRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'svc_1',
    subscriptionId: 7,
    serviceType: 'WEBSITE',
    name: 'test.example.dz',
    status: 'Active',
    providerId: 1,
    providerRef: 'testuser',
    internalServiceId: 'sub_uuid',
    config: { packageName: 'virtanis_v_start', username: 'testuser' },
    metadata: {},
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function subscriptionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    uuid: 'sub_uuid',
    userId: 42,
    domain: 'test.example.dz',
    status: 'Active',
    ...overrides,
  };
}

function makePrisma(overrides: Record<string, unknown> = {}) {
  const hsUpdate = vi.fn();
  const hsWhereResult = { first: vi.fn(), all: vi.fn(), update: hsUpdate };
  const subWhereResult = { first: vi.fn(), update: vi.fn() };
  const providerWhereResult = { first: vi.fn(), all: vi.fn(), update: vi.fn(() => Promise.resolve()) };
  const userWhereResult = { first: vi.fn() };
  const base = {
    orm: {
      HostingService: {
        where: vi.fn(() => hsWhereResult),
        update: vi.fn(() => Promise.resolve()),
        create: vi.fn(() => Promise.resolve(hostingServiceRow())),
      },
      Subscription: {
        where: vi.fn(() => subWhereResult),
        update: vi.fn(() => Promise.resolve()),
        create: vi.fn(() => Promise.resolve(subscriptionRow())),
      },
      HostingProvider: {
        where: vi.fn(() => providerWhereResult),
      },
      User: { where: vi.fn(() => userWhereResult), create: vi.fn() },
      PackageChange: {
        create: vi.fn(() => Promise.resolve()),
      },
      ServiceUsage: {
        where: vi.fn(() => ({ first: vi.fn() })),
        create: vi.fn(() => Promise.resolve()),
      },
    },
    ...overrides,
  };
  return {
    prisma: base as unknown as PrismaService,
    hsUpdate,
    hsWhereResult,
    subWhereResult,
    providerWhereResult,
    userWhereResult,
  };
}

function makeRuntime(overrides: Record<string, unknown> = {}) {
  return {
    getProviderRow: vi.fn(async (id: number) => providerRow(id)),
    createAccount: vi.fn(async () => ({
      username: 'testuser',
      domain: 'test.example.dz',
      packageName: 'virtanis_v_start',
      ipAddress: '197.204.88.14',
      serverName: 'whm.example.com',
    })),
    accountSummary: vi.fn(async () => ({
      username: 'testuser',
      domain: 'test.example.dz',
      status: 'Active',
      suspended: false,
      ipAddress: '197.204.88.14',
      serverName: 'whm.example.com',
      plan: 'virtanis_v_start',
      diskUsedGb: 1,
      diskLimitGb: 5,
    })),
    suspendAccount: vi.fn(),
    unsuspendAccount: vi.fn(),
    removeAccount: vi.fn(),
    changePackage: vi.fn(),
    changePassword: vi.fn(),
    getUsage: vi.fn(async () => ({
      metrics: [
        { metric: 'disk_used_gb', value: 1, unit: 'GB', available: true },
      ],
      source: 'whm',
    })),
    getSslInfo: vi.fn(async () => ({ status: 'Active', domain: 'test.example.dz' })),
    enableAutoSsl: vi.fn(),
    dumpZone: vi.fn(async () => []),
    addZoneRecord: vi.fn(async () => ({ line: 1 })),
    editZoneRecord: vi.fn(),
    removeZoneRecord: vi.fn(),
    listPackages: vi.fn(async () => [
      { name: 'virtanis_v_student', diskMb: 3072, bandwidthMb: null, maxWebsites: null, maxEmail: 5, maxDatabases: 2, maxFtp: null },
      { name: 'virtanis_v_start', diskMb: 20480, bandwidthMb: null, maxWebsites: null, maxEmail: 15, maxDatabases: 10, maxFtp: null },
      { name: 'virtanis_v_business', diskMb: 51200, bandwidthMb: null, maxWebsites: null, maxEmail: 50, maxDatabases: 25, maxFtp: null },
      { name: 'virtanis_v_pro', diskMb: 102400, bandwidthMb: null, maxWebsites: null, maxEmail: 100, maxDatabases: 50, maxFtp: null },
    ]),
    createPackage: vi.fn(),
    updatePackage: vi.fn(),
    listMailboxes: vi.fn(async () => []),
    createMailbox: vi.fn(),
    deleteMailbox: vi.fn(),
    setMailboxPassword: vi.fn(),
    listForwarders: vi.fn(async () => []),
    addForwarder: vi.fn(),
    deleteForwarder: vi.fn(),
    listDatabasesAndUsers: vi.fn(async () => ({})),
    listDatabases: vi.fn(async () => []),
    createDatabase: vi.fn(),
    deleteDatabase: vi.fn(),
    setDatabaseUserPrivileges: vi.fn(),
    listFtpAccounts: vi.fn(async () => []),
    addFtpAccount: vi.fn(),
    deleteFtpAccount: vi.fn(),
    setFtpPassword: vi.fn(),
    listBackups: vi.fn(async () => []),
    restoreBackup: vi.fn(async () => ({ jobId: 'jb_1' })),
    downloadBackup: vi.fn(async () => ({ url: 'https://whm.example.com/download' })),
    ...overrides,
  } as unknown as ProviderRuntimeService;
}

function makeOperations(overrides: Record<string, unknown> = {}) {
  return {
    run: vi.fn(async (_context: unknown, fn: () => Promise<unknown>) => {
      const value = await fn();
      return { operationId: 'op_1', value };
    }),
    recordServiceEvent: vi.fn(async () => {}),
    recoverStaleOperations: vi.fn(async () => ({ recovered: 0, operationIds: [] })),
    ...overrides,
  } as unknown as ProviderOperationService;
}

describe('HostingAdminService', () => {
  let prisma: ReturnType<typeof makePrisma>['prisma'];
  let hsUpdate: ReturnType<typeof makePrisma>['hsUpdate'];
  let hsWhereResult: ReturnType<typeof makePrisma>['hsWhereResult'];
  let subWhereResult: ReturnType<typeof makePrisma>['subWhereResult'];
  let providerWhereResult: ReturnType<typeof makePrisma>['providerWhereResult'];
  let userWhereResult: ReturnType<typeof makePrisma>['userWhereResult'];
  let runtime: ReturnType<typeof makeRuntime>;
  let operations: ReturnType<typeof makeOperations>;
  let service: HostingAdminService;

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const m = makePrisma();
    prisma = m.prisma;
    hsUpdate = m.hsUpdate;
    hsWhereResult = m.hsWhereResult;
    subWhereResult = m.subWhereResult;
    providerWhereResult = m.providerWhereResult;
    userWhereResult = m.userWhereResult;
    runtime = makeRuntime();
    operations = makeOperations();
    service = new HostingAdminService(prisma, runtime, operations);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('provisions an account and links it to HostingService', async () => {
    const created = hostingServiceRow();
    (prisma.orm.HostingService.create as any).mockResolvedValue(created);
    hsWhereResult.all.mockResolvedValue([]);
    subWhereResult.first.mockResolvedValue(subscriptionRow());
    providerWhereResult.all.mockResolvedValue([providerRow(1)]);
    userWhereResult.first.mockResolvedValue({ id: 99 });

    const result = await service.provisionAccount(
      {
        providerId: '1',
        domain: 'test.example.dz',
        email: 'owner@example.dz',
        planId: 'v-start',
      },
      { staffId: 1, actor: 'Admin', ipAddress: '127.0.0.1' },
    );

    expect(result.message).toContain('provisioned');
    expect(operations.run).toHaveBeenCalled();
    expect(operations.recordServiceEvent).toHaveBeenCalledWith(
      'svc_1',
      expect.objectContaining({
        operation: 'whm.createacct',
        internalServiceId: 'sub_uuid',
        providerAccountRef: 'testuser',
      }),
      'Success',
      undefined,
      'op_1',
    );
    expect(prisma.orm.HostingService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 1,
        providerRef: 'testuser',
        internalServiceId: 'sub_uuid',
      }),
    );
    expect(hsWhereResult.all).toHaveBeenCalled();
  });

  it('rejects provisioning when the provider package is missing or quotas are insufficient', async () => {
    const admin = { staffId: 1, actor: 'Admin', ipAddress: '127.0.0.1' };
    hsWhereResult.all.mockResolvedValue([]);
    subWhereResult.first.mockResolvedValue(subscriptionRow());
    userWhereResult.first.mockResolvedValue({ id: 99 });
    (runtime.listPackages as any).mockResolvedValueOnce([]);
    await expect(
      service.provisionAccount(
        {
          providerId: '1',
          domain: 'test.example.dz',
          email: 'owner@example.dz',
          planId: 'v-start',
        },
        admin,
      ),
    ).rejects.toThrow(/was not found/i);
    expect(runtime.createAccount).not.toHaveBeenCalled();

    (runtime.listPackages as any).mockResolvedValueOnce([
      { name: 'virtanis_v_start', diskMb: 1024, bandwidthMb: null, maxEmail: 2, maxDatabases: 1, maxFtp: null },
    ]);
    await expect(
      service.provisionAccount(
        {
          providerId: '1',
          domain: 'test.example.dz',
          email: 'owner@example.dz',
          planId: 'v-start',
        },
        admin,
      ),
    ).rejects.toThrow(/quotas are below/i);
    expect(runtime.createAccount).not.toHaveBeenCalled();
    expect(prisma.orm.HostingService.create).not.toHaveBeenCalled();
  });

  it('lists and synchronizes Virtanis packages with the provider', async () => {
    const admin = { staffId: 1, actor: 'Admin', ipAddress: '127.0.0.1' };
    const listed = await service.listPackages({ providerId: '1' }, admin);
    expect(listed.data.packages).toHaveLength(4);
    expect(operations.run).toHaveBeenCalledWith(
      expect.objectContaining({ operation: 'whm.listpkgs', providerId: 1 }),
      expect.any(Function),
    );

    (runtime.listPackages as any).mockResolvedValueOnce([
      { name: 'virtanis_v_student', diskMb: 3072, bandwidthMb: 102400, maxEmail: 5, maxDatabases: 2, maxFtp: 3 },
      { name: 'virtanis_v_start', diskMb: 1024, bandwidthMb: null, maxEmail: 10, maxDatabases: 5, maxFtp: null },
    ]);
    const synced = await service.syncPackages({ providerId: '1' }, admin);
    expect(synced.data).toMatchObject({
      created: ['virtanis_v_business', 'virtanis_v_pro'],
      updated: ['virtanis_v_start'],
      unchanged: ['virtanis_v_student'],
    });
    expect(runtime.updatePackage).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        name: 'virtanis_v_start',
        diskMb: 20480,
        bandwidthMb: 614400,
        maxEmail: 15,
        maxDatabases: 10,
        maxFtp: 15,
      }),
    );
    expect(runtime.createPackage).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        name: 'virtanis_v_business',
        diskMb: 51200,
        bandwidthMb: 1536000,
        maxEmail: 50,
        maxDatabases: 25,
        maxFtp: 50,
      }),
    );
    expect(
      (operations.run as any).mock.calls.some(
        (call: any[]) => call[0]?.operation === 'whm.addpkg',
      ),
    ).toBe(true);
    expect(
      (operations.run as any).mock.calls.some(
        (call: any[]) => call[0]?.operation === 'whm.editpkg',
      ),
    ).toBe(true);
  });

  it('syncs provider packages using configured quotes and package mapping', async () => {
    const catalog = {
      getPlans: vi.fn(async () => ({
        plans: [
          {
            id: 'v-business',
            name: 'V-Business',
            priceDzd: 8500,
            billingPeriod: 'year' as const,
            audience: { en: 'SMEs', fr: 'PME' },
            specs: {
              diskGb: 50,
              bandwidthGb: 1500,
              websites: 20,
              mailboxes: 50,
              databases: 25,
              subdomains: 50,
              ftpAccounts: 60,
              inodes: 300000,
              php: true,
              nodejs: true,
              redis: true,
              ssl: true,
              backups: true,
            },
          },
        ],
        source: 'database' as const,
      })),
      resolvePanelPackageMapping: vi.fn(async (plan: any) => ({
        packageName: 'virtanis_business_v2',
        diskGb: plan.specs.diskGb,
        bandwidthGb: plan.specs.bandwidthGb,
        websites: plan.specs.websites,
        mailboxes: plan.specs.mailboxes,
        databases: plan.specs.databases,
        subdomains: plan.specs.subdomains,
        ftpAccounts: plan.specs.ftpAccounts,
        inodes: plan.specs.inodes,
        php: plan.specs.php,
        nodejs: plan.specs.nodejs,
        redis: plan.specs.redis,
        ssl: plan.specs.ssl,
        backups: plan.specs.backups,
      })),
    };
    const serviceWithCatalog = new HostingAdminService(
      prisma,
      runtime,
      operations,
      catalog as never,
    );
    (runtime.listPackages as any).mockResolvedValueOnce([]);

    const synced = await serviceWithCatalog.syncPackages(
      { providerId: '1' },
      { staffId: 1, actor: 'Admin', ipAddress: '127.0.0.1' },
    );

    expect(synced.data.created).toEqual(['virtanis_business_v2']);
    expect(runtime.createPackage).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        name: 'virtanis_business_v2',
        diskMb: 51200,
        bandwidthMb: 1536000,
        maxEmail: 50,
        maxDatabases: 25,
        maxFtp: 60,
      }),
    );
  });

  it('inspects an account and persists service status', async () => {
    const svc = hostingServiceRow();
    (prisma.orm.HostingService.where() as any).first.mockResolvedValue(svc);
    (prisma.orm.Subscription.where() as any).first.mockResolvedValue(
      subscriptionRow(),
    );

    const result = await service.inspectAccount('svc_1', {
      staffId: 1,
      actor: 'Admin',
      ipAddress: '127.0.0.1',
    });

    expect(result.data.account.username).toBe('testuser');
    expect(hsUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'Active' }),
    );
  });

  it('suspends then unsuspends an account', async () => {
    const svc = hostingServiceRow();
    const sub = subscriptionRow();
    (prisma.orm.HostingService.where() as any).first.mockResolvedValue(svc);
    (prisma.orm.Subscription.where() as any).first.mockResolvedValue(sub);

    const suspended = await service.suspendAccount(
      { serviceId: 'svc_1', reason: 'Test' },
      { staffId: 1, actor: 'Admin', ipAddress: '127.0.0.1' },
    );
    expect(suspended.data.status).toBe('Suspended');
    expect(runtime.suspendAccount).toHaveBeenCalledWith(1, 'testuser', 'Test');

    const unsuspended = await service.unsuspendAccount('svc_1', {
      staffId: 1,
      actor: 'Admin',
      ipAddress: '127.0.0.1',
    });
    expect(unsuspended.data.status).toBe('Active');
    expect(runtime.unsuspendAccount).toHaveBeenCalledWith(1, 'testuser');
  });

  it('terminates with explicit confirmation', async () => {
    const svc = hostingServiceRow();
    const sub = subscriptionRow();
    (prisma.orm.HostingService.where() as any).first.mockResolvedValue(svc);
    (prisma.orm.Subscription.where() as any).first.mockResolvedValue(sub);

    await expect(
      service.terminateAccount(
        { serviceId: 'svc_1', confirm: 'wrong' },
        { staffId: 1, actor: 'Admin', ipAddress: '127.0.0.1' },
      ),
    ).rejects.toThrow(/confirmation/);

    await service.terminateAccount(
      { serviceId: 'svc_1', confirm: 'TERMINATE' },
      { staffId: 1, actor: 'Admin', ipAddress: '127.0.0.1' },
    );
    expect(runtime.removeAccount).toHaveBeenCalledWith(1, 'testuser');
    expect(
      hsUpdate.mock.calls.some((c: any) => c[0]?.status === 'Expired'),
    ).toBe(true);
  });
});
