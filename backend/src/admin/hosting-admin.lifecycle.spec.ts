import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProviderOperationService } from '../lib/providers/provider-operation.service.js';
import { ProviderRuntimeService } from '../lib/providers/provider-runtime.service.js';
import { HostingAdminService } from './hosting-admin.service.js';

type Row = Record<string, any>;

class FakeModel {
  rows: Row[] = [];
  private seq = 0;

  constructor(private readonly name: string) {}

  where(query: Record<string, any>) {
    const matches = (row: Row) =>
      Object.entries(query).every(([key, value]) => row[key] === value);
    const self = this;
    return {
      async first() {
        return self.rows.find(matches) ?? null;
      },
      async all() {
        return self.rows.filter(matches);
      },
      async update(data: Row) {
        for (const row of self.rows.filter(matches)) Object.assign(row, data);
        return self.rows.find(matches) ?? null;
      },
      async delete() {
        self.rows = self.rows.filter((row) => !matches(row));
      },
    };
  }

  async create(data: Row) {
    const row: Row = {
      id: data.id ?? `${this.name}_${++this.seq}`,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...data,
    };
    this.rows.push(row);
    return row;
  }
}

function makePrisma() {
  const orm = {
    HostingProvider: new FakeModel('HostingProvider'),
    Subscription: new FakeModel('Subscription'),
    User: new FakeModel('User'),
    HostingService: new FakeModel('HostingService'),
    ProviderOperation: new FakeModel('ProviderOperation'),
    ServiceEvent: new FakeModel('ServiceEvent'),
    ServiceUsage: new FakeModel('ServiceUsage'),
    BackupRestoreRequest: new FakeModel('BackupRestoreRequest'),
  };
  return { prisma: { orm } as unknown as PrismaService, orm };
}

function seedProvider(orm: ReturnType<typeof makePrisma>['orm']) {
  return orm.HostingProvider.create({
    id: 1,
    name: 'Plus Datacenter',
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
    connectionStatus: 'Online',
    apiStatus: 'Healthy',
    activeServices: 0,
    lastSync: null,
    externalId: 'PRV-PLUS',
  });
}

function makeRuntime() {
  return {
    getProviderRow: vi.fn(async () => ({
      id: 1,
      name: 'Plus Datacenter',
      endpoint: 'https://whm.example.com',
      providerKind: 'plus_datacenter',
      defaultServer: null,
      defaultPackage: null,
      maintenanceMode: false,
      connectionStatus: 'Online',
    })),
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
    suspendAccount: vi.fn(async () => {}),
    unsuspendAccount: vi.fn(async () => {}),
    removeAccount: vi.fn(async () => {}),
    changePackage: vi.fn(async () => {}),
    changePassword: vi.fn(async () => {}),
    listMailboxes: vi.fn(async () => []),
    listForwarders: vi.fn(async () => []),
    listPackages: vi.fn(async () => [
      { name: 'virtanis_v_student', diskMb: 3072, bandwidthMb: null, maxEmail: 5, maxDatabases: 2, maxFtp: null },
      { name: 'virtanis_v_start', diskMb: 20480, bandwidthMb: null, maxEmail: 15, maxDatabases: 10, maxFtp: null },
      { name: 'virtanis_v_business', diskMb: 51200, bandwidthMb: null, maxEmail: 50, maxDatabases: 25, maxFtp: null },
      { name: 'virtanis_v_pro', diskMb: 102400, bandwidthMb: null, maxEmail: 100, maxDatabases: 50, maxFtp: null },
    ]),
    createPackage: vi.fn(async () => {}),
    updatePackage: vi.fn(async () => {}),
    getAdapter: vi.fn(async () => ({
      listDatabasesAndUsers: vi.fn(async () => ({ databases: [], users: [] })),
    })),
    listFtpAccounts: vi.fn(async () => []),
  } as unknown as ProviderRuntimeService;
}

const adminContext = {
  staffId: 1,
  actor: 'Admin',
  ipAddress: '127.0.0.1',
};

describe('HostingAdminService lifecycle through the Virtanis interface', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('provisions, inspects, modifies, suspends, unsuspends and terminates with linked operation logs and service events', async () => {
    const { prisma, orm } = makePrisma();
    await seedProvider(orm);
    const runtime = makeRuntime();
    const operations = new ProviderOperationService(prisma);
    const service = new HostingAdminService(prisma, runtime, operations);

    const provisioned = await service.provisionAccount(
      {
        providerId: '1',
        domain: 'test.example.dz',
        email: 'owner@example.dz',
        planId: 'v-start',
        username: 'testuser',
        password: 'InitialSecret123!',
      },
      adminContext,
    );
    const internalServiceId = provisioned.data.internalServiceId as string;
    const hostingServiceId = provisioned.data.hostingServiceId as string;

    expect(internalServiceId).toBeTruthy();
    expect(hostingServiceId).toBeTruthy();

    const inspected = await service.inspectAccount(hostingServiceId, adminContext);
    expect(inspected.data.internalServiceId).toBe(internalServiceId);

    // Read/list operations are also logged and linked.
    await service.emailList({ serviceId: hostingServiceId }, adminContext);
    await service.databaseList({ serviceId: hostingServiceId }, adminContext);
    await service.ftpList({ serviceId: hostingServiceId }, adminContext);

    const suspended = await service.suspendAccount(
      { serviceId: hostingServiceId, reason: 'Lifecycle test' },
      adminContext,
    );
    expect(suspended.data.internalServiceId).toBe(internalServiceId);

    const unsuspended = await service.unsuspendAccount(hostingServiceId, adminContext);
    expect(unsuspended.data.internalServiceId).toBe(internalServiceId);

    // A failed provider mutation is recorded with the same linkage and can be retried.
    (runtime.changePackage as any).mockRejectedValueOnce(new Error('provider timeout'));
    await expect(
      service.changePackage(
        { serviceId: hostingServiceId, packageName: 'virtanis_v_business' },
        adminContext,
      ),
    ).rejects.toThrow(/provider timeout/);

    const changed = await service.changePackage(
      { serviceId: hostingServiceId, packageName: 'virtanis_v_business' },
      adminContext,
    );
    expect(changed.data.internalServiceId).toBe(internalServiceId);

    const changedPassword = await service.changePassword(
      { serviceId: hostingServiceId, password: 'NewSecretPassword123!' },
      adminContext,
    );
    expect(changedPassword.data.internalServiceId).toBe(internalServiceId);

    const terminated = await service.terminateAccount(
      { serviceId: hostingServiceId, confirm: 'testuser' },
      adminContext,
    );
    expect(terminated.data.internalServiceId).toBe(internalServiceId);

    const ops = orm.ProviderOperation.rows;
    const names = ops.map((op) => op.operation);
    for (const expected of [
      'whm.createacct',
      'whm.accountsummary',
      'uapi.email.list_pops',
      'uapi.mysql.list_databases',
      'uapi.ftp.list_ftp',
      'whm.suspendacct',
      'whm.unsuspendacct',
      'whm.changepackage',
      'whm.passwd',
      'whm.removeacct',
    ]) {
      expect(names).toContain(expected);
    }
    for (const op of ops) {
      expect(op.internalServiceId).toBe(internalServiceId);
      expect(op.actorType).toBe('admin');
      expect(op.actorId).toBe('1:Admin');
      expect(op.providerAccountRef).toBe('testuser');
      expect(op.status).toMatch(/^(succeeded|failed)$/);
    }

    const failedChange = ops.find(
      (op) => op.operation === 'whm.changepackage' && op.status === 'failed',
    );
    expect(failedChange).toBeDefined();
    expect(failedChange?.errorCode).toBeTruthy();
    expect(
      ops.some((op) => op.operation === 'whm.changepackage' && op.status === 'succeeded'),
    ).toBe(true);

    const events = orm.ServiceEvent.rows;
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) {
      expect(event.serviceId).toBe(hostingServiceId);
    }
    const eventOperationIds = new Set(events.map((e) => e.metadata?.operationId));
    expect(eventOperationIds.has(provisioned.data.operationId as string)).toBe(true);
    expect(eventOperationIds.has(failedChange?.id)).toBe(true);
    expect(events.some((e) => e.eventType === 'PROVISIONING_COMPLETED')).toBe(true);
    expect(events.some((e) => e.severity === 'Error')).toBe(true);

    // Passwords must never be persisted in provider operation or service event logs.
    const persisted = JSON.stringify([...ops, ...events]);
    expect(persisted).not.toContain('InitialSecret123!');
    expect(persisted).not.toContain('NewSecretPassword123!');
  });

  it('reconciles interrupted operations and relinks orphaned provider accounts', async () => {
    const { prisma, orm } = makePrisma();
    await seedProvider(orm);
    const old = new Date(Date.now() - 60 * 60 * 1000);
    await orm.Subscription.create({
      id: 7,
      uuid: 'sub_orphan',
      userId: 42,
      domain: 'orphan.example.dz',
      planId: 'v-start',
      status: 'Pending',
    });
    await orm.ProviderOperation.create({
      id: 'op_orphan',
      providerId: 1,
      internalServiceId: 'sub_orphan',
      providerAccountRef: 'orphanuser',
      providerKind: 'plus_datacenter',
      operation: 'whm.createacct',
      status: 'succeeded',
      attempts: 1,
      actorType: 'admin',
      actorId: '1:Admin',
      requestSummary: {
        domain: 'orphan.example.dz',
        username: 'orphanuser',
        packageName: 'virtanis_v_start',
      },
      responseSummary: {
        username: 'orphanuser',
        ipAddress: '197.204.88.20',
        serverName: 'whm.example.com',
      },
      startedAt: old,
      completedAt: old,
    });
    await orm.ProviderOperation.create({
      id: 'op_stuck',
      providerId: 1,
      internalServiceId: 'sub_orphan',
      providerAccountRef: 'orphanuser',
      providerKind: 'plus_datacenter',
      operation: 'whm.suspendacct',
      status: 'running',
      attempts: 1,
      startedAt: old,
    });

    const runtime = makeRuntime();
    const operations = new ProviderOperationService(prisma);
    const service = new HostingAdminService(prisma, runtime, operations);

    const result = await service.reconcileOperations({}, adminContext);

    expect(result.data.interrupted).toEqual({
      recovered: 1,
      operationIds: ['op_stuck'],
    });
    expect(result.data.recovered).toEqual([
      expect.objectContaining({
        operationId: 'op_orphan',
        internalServiceId: 'sub_orphan',
        username: 'orphanuser',
        domain: 'orphan.example.dz',
      }),
    ]);

    const stuck = orm.ProviderOperation.rows.find((op) => op.id === 'op_stuck');
    expect(stuck?.status).toBe('failed');
    expect(stuck?.errorCode).toBe('INTERRUPTED');

    const services = orm.HostingService.rows;
    expect(services).toHaveLength(1);
    expect(services[0]).toMatchObject({
      providerId: 1,
      providerRef: 'orphanuser',
      internalServiceId: 'sub_orphan',
      name: 'orphan.example.dz',
      status: 'Active',
    });

    const subscription = orm.Subscription.rows.find((s) => s.id === 7);
    expect(subscription?.status).toBe('Active');
    expect(subscription?.username).toBe('orphanuser');

    const event = orm.ServiceEvent.rows.find(
      (e) => e.metadata?.operationId === 'op_orphan',
    );
    expect(event).toBeDefined();
    expect(event?.serviceId).toBe(services[0].id);
    expect(event?.eventType).toBe('PROVISIONING_COMPLETED');
  });
});
