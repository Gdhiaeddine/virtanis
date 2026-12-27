import { describe, expect, it, vi } from 'vitest';

import { ProvisioningAdminService } from './provisioning-admin.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { QueueProducerService } from '../queue/queue.producers.js';

type Row = Record<string, any>;

interface Table {
  rows: Row[];
  where(filter: Row): {
    first(): Promise<Row | null>;
    all(): Promise<Row[]>;
    update(data: Row): Promise<void>;
  };
  create(data: Row): Promise<Row>;
}

function makeTable(seed: Row[] = []): Table {
  let seq = seed.length;
  return {
    rows: seed,
    where(filter) {
      const match = (row: Row) =>
        Object.entries(filter).every(([key, value]) => row[key] === value);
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

function makeHarness() {
  const tables: Record<string, Table> = {
    ProvisioningJob: makeTable([
      {
        id: 1,
        externalId: 'provision:ORD-1',
        orderId: 'ORD-1',
        customerName: 'Alice Client',
        serviceName: 'example.dz',
        providerName: 'Panel Provider',
        operation: 'create_account',
        status: 'Failed',
        attempts: 3,
        category: 'web',
        planId: 'v-start',
        domainName: 'example.dz',
        errorMessage: 'Provider timeout',
        providerResponse: null,
        currentStep: 'create_provider_resource',
        createdAt: new Date(),
        updatedAt: new Date(),
        completedAt: null,
        providerId: 2,
        providerRef: null,
        amountDzd: '4500',
        paymentMethod: 'Chargily',
        dispatchCount: 1,
        lastDispatchAt: new Date(),
      },
      {
        id: 2,
        externalId: 'provision:ORD-2',
        orderId: 'ORD-2',
        customerName: 'Bob Client',
        serviceName: 'vps.example.dz',
        providerName: 'Hypervisor',
        operation: 'provision_vps',
        status: 'Completed',
        attempts: 1,
        category: 'vps',
        planId: 'v-vps-2',
        domainName: 'vps.example.dz',
        errorMessage: null,
        providerResponse: 'Provisioned',
        currentStep: 'completed',
        createdAt: new Date(),
        updatedAt: new Date(),
        completedAt: new Date(),
        providerId: 3,
        providerRef: 'vm-123',
        amountDzd: '15000',
        paymentMethod: 'Chargily',
        dispatchCount: 1,
        lastDispatchAt: new Date(),
      },
    ]),
    ProvisioningAttempt: makeTable([
      {
        id: 'attempt-1',
        jobId: 1,
        attemptNumber: 1,
        status: 'Started',
        startedAt: new Date(),
        completedAt: null,
        errorMessage: null,
        providerRequest: null,
        providerResponse: null,
        durationMs: null,
      },
      {
        id: 'attempt-2',
        jobId: 1,
        attemptNumber: 2,
        status: 'Failed',
        startedAt: new Date(),
        completedAt: new Date(),
        errorMessage: 'Provider timeout',
        providerRequest: null,
        providerResponse: null,
        durationMs: 5000,
      },
    ]),
  };

  let enqueuedJobs: any[] = [];
  const queueProducer = {
    enqueueProvisioning: vi.fn(async (job: any) => {
      enqueuedJobs.push(job);
    }),
    enqueueEmail: vi.fn(async () => undefined),
  } as unknown as QueueProducerService;

  const providerRuntime = {
    accountSummary: vi.fn(async () => null),
  } as unknown as any;

  const prisma = {
    orm: tables,
  } as unknown as PrismaService;

  const service = new ProvisioningAdminService(
    prisma,
    queueProducer,
    providerRuntime,
  );

  return { service, tables, queueProducer, providerRuntime, enqueuedJobs };
}

describe('ProvisioningAdminService', () => {
  it('lists provisioning jobs with pagination', async () => {
    const { service } = makeHarness();

    const result = await service.listJobs({ limit: 10, offset: 0 });

    expect(result.total).toBe(2);
    expect(result.jobs).toHaveLength(2);
    expect(result.jobs[0]).toMatchObject({
      id: 1,
      orderId: 'ORD-1',
      status: 'Failed',
    });
  });

  it('filters jobs by status', async () => {
    const { service } = makeHarness();

    const result = await service.listJobs({ status: 'Failed' });

    expect(result.total).toBe(1);
    expect(result.jobs[0].orderId).toBe('ORD-1');
  });

  it('returns job detail with provider info', async () => {
    const { service } = makeHarness();

    const job = await service.getJob(1);

    expect(job).toMatchObject({
      id: 1,
      orderId: 'ORD-1',
      status: 'Failed',
      providerId: 2,
      providerRef: null,
      attempts: 3,
    });
  });

  it('returns null for missing job', async () => {
    const { service } = makeHarness();

    const job = await service.getJob(999);
    expect(job).toBeNull();
  });

  it('returns job attempt history', async () => {
    const { service } = makeHarness();

    const history = await service.getJobHistory(1);

    expect(history).toHaveLength(2);
    expect(history[0].attemptNumber).toBe(1);
    expect(history[1].attemptNumber).toBe(2);
    expect(history[1].status).toBe('Failed');
  });

  it('retries a failed job and re-queues it', async () => {
    const { service, queueProducer, tables } = makeHarness();

    const result = await service.retryJob(1, 'admin@test.dz', '127.0.0.1');

    expect(result).toMatchObject({
      jobId: 1,
      status: 'Queued',
      dispatchCount: 2,
    });

    const job = tables.ProvisioningJob.rows.find((r) => r.id === 1);
    expect(job.status).toBe('Queued');
    expect(job.dispatchCount).toBe(2);
    expect(job.errorMessage).toBeNull();
    expect(queueProducer.enqueueProvisioning).toHaveBeenCalledTimes(1);
  });

  it('rejects retrying a completed job', async () => {
    const { service } = makeHarness();

    await expect(service.retryJob(2, 'admin@test.dz', '127.0.0.1')).rejects.toThrow(
      'Cannot retry a job in status Completed.',
    );
  });

  it('cancels a queued/processing job', async () => {
    const { service, tables } = makeHarness();

    // Create a queued job
    await tables.ProvisioningJob.create({
      id: 3,
      orderId: 'ORD-3',
      customerName: 'Test',
      serviceName: 'test.dz',
      providerName: 'Provider',
      operation: 'create_account',
      status: 'Queued',
      attempts: 0,
      category: 'web',
      planId: 'v-start',
      domainName: 'test.dz',
      errorMessage: null,
      providerResponse: null,
      currentStep: 'pending',
      createdAt: new Date(),
      updatedAt: new Date(),
      completedAt: null,
      providerId: 2,
      providerRef: null,
      amountDzd: '1000',
      paymentMethod: 'Chargily',
      dispatchCount: 1,
      lastDispatchAt: new Date(),
    });

    const result = await service.cancelJob(3, 'admin@test.dz', '127.0.0.1');

    expect(result).toMatchObject({ jobId: 3, status: 'Cancelled' });
    const job = tables.ProvisioningJob.rows.find((r) => r.id === 3);
    expect(job.status).toBe('Cancelled');
    expect(job.errorMessage).toContain('Cancelled by admin');
  });

  it('rejects cancelling a completed job', async () => {
    const { service } = makeHarness();

    await expect(service.cancelJob(2, 'admin@test.dz', '127.0.0.1')).rejects.toThrow(
      'Cannot cancel a job in status Completed.',
    );
  });

  it('idempotency key prevents duplicate retry', async () => {
    const { service, queueProducer, tables } = makeHarness();

    // First retry with idempotency key
    const result1 = await service.retryJob(1, 'admin@test.dz', '127.0.0.1', 'idem-key-1');

    expect(result1).toMatchObject({
      jobId: 1,
      status: 'Queued',
      dispatchCount: 2,
    });
    expect(queueProducer.enqueueProvisioning).toHaveBeenCalledTimes(1);

    // Second retry with same idempotency key - should not re-arm
    const result2 = await service.retryJob(1, 'admin@test.dz', '127.0.0.1', 'idem-key-1');

    expect(result2).toMatchObject({
      jobId: 1,
      status: 'Queued',
      dispatchCount: 2,
    });
    // enqueueProvisioning should NOT be called again
    expect(queueProducer.enqueueProvisioning).toHaveBeenCalledTimes(1);

    // Job dispatch count should not have increased
    const job = tables.ProvisioningJob.rows.find((r) => r.id === 1);
    expect(job.dispatchCount).toBe(2);
  });

  it('idempotency key is stored on the job when retrying', async () => {
    const { service, tables } = makeHarness();

    await service.retryJob(1, 'admin@test.dz', '127.0.0.1', 'idem-key-2');

    const job = tables.ProvisioningJob.rows.find((r) => r.id === 1);
    expect(job.idempotencyKey).toBe('idem-key-2');
  });
});
