import { UnrecoverableError } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';

import { ProvisionService } from './provision.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

type Row = Record<string, any>;

interface Table {
  rows: Row[];
  where(filter: Row): {
    first(): Promise<Row | null>;
    all(): Promise<Row[]>;
    update(data: Row): Promise<Row | null>;
  };
  create(data: Row): Promise<Row>;
}

function makeTable(seed: Row[] = []): Table {
  let seq = 0;
  return {
    rows: seed,
    where(filter) {
      const match = (row: Row) =>
        Object.entries(filter).every(([key, value]) => row[key] === value);
      return {
        first: async () => seed.find(match) ?? null,
        all: async () => seed.filter(match),
        update: async (data) => {
          const matched = seed.filter(match);
          for (const row of matched) Object.assign(row, data);
          return matched[0] ?? null;
        },
      };
    },
    create: async (data) => {
      const row = {
        id: data.id ?? `row-${++seq}`,
        ...data,
      };
      seed.push(row);
      return row;
    },
  };
}

function makeHarness(options: {
  order?: Row;
  job?: Row;
  user?: Row | null;
} = {}) {
  const tables: Record<string, Table> = {
    Order: makeTable(
      options.order
        ? [options.order]
        : [
            {
              id: 10,
              orderId: 'VRT-ORDER-1',
              userId: 7,
              email: 'client@example.dz',
              fullName: 'Amine Client',
              planId: 'v-start',
              planName: 'Start Hosting',
              category: 'web',
              domainName: 'example.dz',
              totalAmountDzd: '4500',
              paymentMethod: 'Chargily',
              status: 'Paid',
            },
          ],
    ),
    User: makeTable(
      options.user === undefined
        ? [{ id: 7, email: 'client@example.dz' }]
        : options.user
          ? [options.user]
          : [],
    ),
    ProvisioningJob: makeTable(
      options.job
        ? [options.job]
        : [
            {
              id: 1,
              externalId: 'provision:VRT-ORDER-1',
              orderId: 'VRT-ORDER-1',
              status: 'Queued',
              dispatchCount: 1,
              attempts: 0,
              providerData: null,
              providerRef: null,
            },
          ],
    ),
    ProvisioningAttempt: makeTable(),
    Subscription: makeTable(),
    HostingService: makeTable(),
    VpsServer: makeTable(),
    ServiceEvent: makeTable(),
  };

  const prisma = {
    orm: tables,
    db: {
      transaction: vi.fn(
        async (fn: (tx: { orm: Record<string, Table> }) => Promise<unknown>) =>
          fn({ orm: tables }),
      ),
    },
  };

  const provisioned = {
    provider: 'hestiacp' as const,
    username: 'sampleacct',
    serverName: 'web01.virtanis.net',
    ipAddress: '197.204.88.14',
    controlPanelUrl: 'https://panel.virtanis.net:8443',
    nameservers: ['ns1.virtanis.net', 'ns2.virtanis.net'],
    packageName: 'virtanis_v_start',
  };

  const hostingPanel = {
    providerName: 'hestiacp' as const,
    isConfigured: true,
    createAccount: vi.fn(async () => ({ ...provisioned })),
    issueSsl: vi.fn(async () => undefined),
    suspendAccount: vi.fn(async () => undefined),
    unsuspendAccount: vi.fn(async () => undefined),
    syncMailbox: vi.fn(async () => undefined),
    syncDatabase: vi.fn(async () => undefined),
    generateSsoUrl: vi.fn(async () => 'https://panel.example'),
  };
  const vpsHypervisor = {
    provisionInstance: vi.fn(async () => {
      throw new Error('not used');
    }),
  };
  const provider = {
    id: 2,
    name: 'Panel Provider',
    providerKind: 'hestiacp',
    endpoint: 'https://panel.virtanis.net',
  };
  const providerSelection = {
    selectProvider: vi.fn(async () => provider),
    selectProviderId: vi.fn(async () => provider.id),
    isPlusProvider: vi.fn(() => false),
  };
  const catalog = {
    findPlan: vi.fn(async () => ({
      id: 'v-start',
      name: 'Start',
      priceDzd: 2500,
    })),
    getPlans: vi.fn(async () => ({
      plans: [{ id: 'v-start', name: 'Start', priceDzd: 2500 }],
    })),
    resolvePanelPackageMapping: vi.fn(async () => ({
      packageName: 'virtanis_v_start',
      diskGb: 5,
      bandwidthGb: 100,
      mailboxes: 5,
      databases: 2,
      ftpAccounts: 2,
      websites: 1,
      subdomains: 5,
      inodes: 50000,
      nodejs: false,
      redis: false,
      ssl: true,
      backups: true,
    })),
    resolveProviderPackageName: vi.fn(async () => 'virtanis_v_start'),
  };
  const queueProducer = {
    enqueueEmail: vi.fn(async () => undefined),
    enqueueProvisioning: vi.fn(async () => undefined),
  };

  const service = new ProvisionService(
    {} as never,
    prisma as unknown as PrismaService,
    hostingPanel as never,
    vpsHypervisor as never,
    {} as never,
    {} as never,
    providerSelection as never,
    catalog as never,
    queueProducer as never,
    {} as never,
  );

  return {
    service,
    tables,
    hostingPanel,
    vpsHypervisor,
    providerSelection,
    catalog,
    queueProducer,
    prisma,
  };
}

const jobData = {
  provisioningJobId: 1,
  orderId: 'VRT-ORDER-1',
  dispatchCount: 1,
};

describe('ProvisionService.processProvisioningJob', () => {
  it('provisions a Paid order, syncs the service in a transaction and completes the job', async () => {
    const h = makeHarness();

    const result = await h.service.processProvisioningJob(jobData);

    expect(result).toMatchObject({
      status: 'active',
      ipAddress: '197.204.88.14',
    });
    expect(h.hostingPanel.createAccount).toHaveBeenCalledTimes(1);
    expect(h.providerSelection.selectProvider).toHaveBeenCalledWith('hosting');
    expect(h.prisma.db.transaction).toHaveBeenCalledTimes(1);

    expect(h.tables.ProvisioningJob.rows[0]).toMatchObject({
      status: 'Completed',
      currentStep: 'completed',
      providerId: 2,
      providerRef: 'sampleacct',
      providerName: 'Panel Provider',
    });
    expect(h.tables.ProvisioningAttempt.rows).toHaveLength(1);
    expect(h.tables.ProvisioningAttempt.rows[0]).toMatchObject({
      status: 'Succeeded',
      attemptNumber: 1,
    });
    expect(h.tables.Order.rows[0]).toMatchObject({ status: 'Active' });
    expect(h.tables.Subscription.rows).toHaveLength(1);
    expect(h.tables.HostingService.rows).toHaveLength(1);
    expect(h.tables.HostingService.rows[0]).toMatchObject({
      status: 'Active',
      providerId: 2,
      providerRef: 'sampleacct',
      name: 'example.dz',
    });
    expect(h.queueProducer.enqueueEmail).toHaveBeenCalledWith({
      template: 'provisioned_welcome',
      to: 'client@example.dz',
      dedupeKey: 'welcome:VRT-ORDER-1'.replace(':', '-'),
      data: expect.objectContaining({
        orderId: 'VRT-ORDER-1',
        domainOrHost: 'example.dz',
        ipAddress: '197.204.88.14',
      }),
    });
  });

  it('skips duplicate deliveries for an already completed job without touching the provider', async () => {
    const h = makeHarness();

    await h.service.processProvisioningJob(jobData);
    const second = await h.service.processProvisioningJob(jobData);

    expect(second).toEqual({ skipped: true, reason: 'already_completed' });
    expect(h.hostingPanel.createAccount).toHaveBeenCalledTimes(1);
    expect(h.queueProducer.enqueueEmail).toHaveBeenCalledTimes(1);
    expect(h.tables.ProvisioningAttempt.rows).toHaveLength(1);
  });

  it('resumes from persisted provider data without recreating the provider account', async () => {
    const h = makeHarness({
      job: {
        id: 1,
        externalId: 'provision:VRT-ORDER-1',
        orderId: 'VRT-ORDER-1',
        status: 'Processing',
        dispatchCount: 1,
        attempts: 1,
        providerId: 2,
        providerName: 'Panel Provider',
        providerRef: 'sampleacct',
        providerData: {
          category: 'web',
          provisioned: {
            provider: 'hestiacp',
            username: 'sampleacct',
            serverName: 'web01.virtanis.net',
            ipAddress: '197.204.88.14',
            controlPanelUrl: 'https://panel.virtanis.net:8443',
            nameservers: ['ns1.virtanis.net', 'ns2.virtanis.net'],
            packageName: 'virtanis_v_start',
          },
          operationId: null,
          planId: 'v-start',
          planName: 'Start Hosting',
          priceDzd: 2500,
          internalServiceId: null,
          packageLimits: {
            diskGb: 5,
            bandwidthGb: 100,
            mailboxes: 5,
            databases: 2,
          },
          phpVersion: 'PHP 8.3',
        },
      },
    });

    const result = await h.service.processProvisioningJob(jobData);

    expect(result).toMatchObject({ status: 'active' });
    expect(h.hostingPanel.createAccount).not.toHaveBeenCalled();
    expect(h.hostingPanel.issueSsl).not.toHaveBeenCalled();
    expect(h.tables.ProvisioningAttempt.rows).toHaveLength(1);
    expect(h.tables.ProvisioningAttempt.rows[0]).toMatchObject({
      attemptNumber: 2,
      status: 'Succeeded',
    });
    expect(h.tables.ProvisioningJob.rows[0]).toMatchObject({
      status: 'Completed',
      providerRef: 'sampleacct',
    });
    expect(h.tables.HostingService.rows).toHaveLength(1);
  });

  it('rejects orders that are not Paid as unrecoverable without calling the provider', async () => {
    const h = makeHarness({
      order: {
        id: 10,
        orderId: 'VRT-ORDER-1',
        userId: 7,
        email: 'client@example.dz',
        fullName: 'Amine Client',
        planId: 'v-start',
        planName: 'Start Hosting',
        category: 'web',
        domainName: 'example.dz',
        totalAmountDzd: '4500',
        paymentMethod: 'Chargily',
        status: 'Pending_Payment',
      },
    });

    await expect(h.service.processProvisioningJob(jobData)).rejects.toBeInstanceOf(
      UnrecoverableError,
    );

    expect(h.hostingPanel.createAccount).not.toHaveBeenCalled();
    expect(h.tables.ProvisioningAttempt.rows).toHaveLength(0);
    expect(h.tables.Order.rows[0]).toMatchObject({ status: 'Pending_Payment' });
    expect(h.queueProducer.enqueueEmail).not.toHaveBeenCalled();
  });

  it('keeps the completed state when the welcome email enqueue fails after commit', async () => {
    const h = makeHarness();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    h.queueProducer.enqueueEmail.mockRejectedValueOnce(new Error('redis down'));

    const result = await h.service.processProvisioningJob(jobData);

    expect(result).toMatchObject({ status: 'active' });
    expect(h.tables.ProvisioningJob.rows[0]).toMatchObject({
      status: 'Completed',
    });
    expect(h.tables.ProvisioningAttempt.rows[0]).toMatchObject({
      status: 'Succeeded',
    });
    expect(h.tables.Order.rows[0]).toMatchObject({ status: 'Active' });
  });
});
