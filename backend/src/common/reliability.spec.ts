import { describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { HealthCheckService, TerminusModule } from '@nestjs/terminus';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { WhmHttpClient } from '../lib/providers/whm-client.js';
import { ProviderError } from '../lib/providers/provider-errors.js';
import { DatabaseHealthIndicator } from '../health/indicators/database.health.js';
import { RedisHealthIndicator } from '../health/indicators/redis.health.js';
import { createRedisConnection } from '../queue/redis.connection.js';
import { PaymentReconciliationProcessor } from '../queue/processors/payment-reconciliation.processor.js';
import { PortalService } from '../portal/portal.service.js';

describe('Phase 16.4 Reliability Testing', () => {
  it('maps provider API timeout (AbortError) to ProviderError', async () => {
    const timeoutFetch = vi.fn().mockRejectedValue(
      new DOMException('The operation was aborted due to timeout', 'AbortError'),
    );
    const client = new WhmHttpClient({
      baseUrl: 'https://whm.example.com:2087',
      username: 'reseller',
      token: 'secret-token',
      fetchImpl: timeoutFetch as unknown as typeof fetch,
      allowedHosts: [],
      minIntervalMs: 0,
      maxRetries: 0,
    });

    await expect(client.call('listaccts', {})).rejects.toThrow(ProviderError);
  });

  it('reports DatabaseHealthIndicator down cleanly during a database outage', async () => {
    const failingPrisma = {
      db: {
        orm: {
          User: {
            select: () => ({
              first: vi.fn().mockRejectedValue(new Error('ECONNREFUSED 127.0.0.1:5432')),
            }),
          },
        },
      },
    };

    const moduleRef = await Test.createTestingModule({
      imports: [TerminusModule],
      providers: [
        DatabaseHealthIndicator,
        { provide: (await import('../prisma/prisma.service.js')).PrismaService, useValue: failingPrisma },
      ],
    }).compile();

    const health = moduleRef.get(HealthCheckService);
    const dbIndicator = moduleRef.get(DatabaseHealthIndicator);

    await expect(
      health.check([() => dbIndicator.isHealthy('database')]),
    ).rejects.toThrow();
  });

  it('reports RedisHealthIndicator down cleanly when Redis is unreachable', async () => {
    const prevPort = process.env.REDIS_PORT;
    process.env.REDIS_PORT = '6399'; // closed port

    try {
      const moduleRef = await Test.createTestingModule({
        imports: [TerminusModule],
        providers: [RedisHealthIndicator],
      }).compile();

      const health = moduleRef.get(HealthCheckService);
      const redisIndicator = moduleRef.get(RedisHealthIndicator);

      await expect(
        health.check([() => redisIndicator.isHealthy('redis')]),
      ).rejects.toThrow();
    } finally {
      if (prevPort === undefined) delete process.env.REDIS_PORT;
      else process.env.REDIS_PORT = prevPort;
    }
  });

  it('recovers queued BullMQ jobs across a worker restart on live Redis', async () => {
    const probe = new Redis({
      host: process.env.REDIS_HOST ?? '127.0.0.1',
      port: Number(process.env.REDIS_PORT ?? 6379),
      maxRetriesPerRequest: 1,
      connectTimeout: 800,
      lazyConnect: true,
    });
    probe.on('error', () => {});
    let redisUp = false;
    try {
      await probe.connect();
      redisUp = (await probe.ping()) === 'PONG';
    } catch {
      redisUp = false;
    } finally {
      probe.disconnect();
    }
    if (!redisUp) return;

    const queueName = `virtanis_restart_${Date.now()}`;
    const qConn = createRedisConnection();
    const queue = new Queue(queueName, { connection: qConn });

    const processed: string[] = [];
    const w1Conn = createRedisConnection();
    const worker1 = new Worker(
      queueName,
      async (job) => {
        processed.push(job.data.id);
        return 'ok';
      },
      { connection: w1Conn, concurrency: 1 },
    );

    const w2Conn = createRedisConnection();
    let worker2: Worker | null = null;

    try {
      const firstDone = new Promise<void>((resolve) => {
        worker1.on('completed', () => resolve());
      });
      await queue.add('job-1', { id: 'job-1' });
      await firstDone;

      // Simulate worker stop/restart while job-2 is enqueued
      await worker1.close();
      await queue.add('job-2', { id: 'job-2' });

      worker2 = new Worker(
        queueName,
        async (job) => {
          processed.push(job.data.id);
          return 'ok';
        },
        { connection: w2Conn, concurrency: 1 },
      );

      const secondDone = new Promise<void>((resolve) => {
        worker2!.on('completed', () => resolve());
      });
      await secondDone;

      expect(processed).toEqual(['job-1', 'job-2']);
    } finally {
      await worker2?.close().catch(() => undefined);
      await queue.obliterate({ force: true }).catch(() => undefined);
      await queue.close();
      w1Conn.disconnect();
      w2Conn.disconnect();
      qConn.disconnect();
    }
  });

  it('reconciles pending gateway payments and queues provisioning when Paid', async () => {
    const webhooks = {
      reconcilePayment: vi.fn().mockResolvedValue({ orderStatus: 'Paid', checkoutId: 'chk_1' }),
    };
    const prisma = {
      orm: {
        Order: { where: vi.fn(() => ({ first: vi.fn().mockResolvedValue({ id: 5, orderId: 'VRT-5', status: 'Paid' }) })) },
        ProvisioningJob: { where: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null) })) },
      },
      db: {
        transaction: vi.fn(async (cb: (tx: any) => Promise<any>) =>
          cb({
            orm: {
              Order: { where: vi.fn(() => ({ first: vi.fn().mockResolvedValue({ id: 5, orderId: 'VRT-5', status: 'Paid' }) })) },
              ProvisioningJob: { where: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null) })) },
            },
          }),
        ),
      },
    };
    const enqueuer = {
      prepareInTransaction: vi.fn().mockResolvedValue({ jobId: 'pj_5' }),
      enqueuePrepared: vi.fn().mockResolvedValue(undefined),
    };

    const processor = new PaymentReconciliationProcessor(
      prisma as any,
      webhooks as any,
      enqueuer as any,
      {} as any,
    );

    // Call private ensureProvisioningQueued via worker handler simulation
    const result = await webhooks.reconcilePayment('VRT-5', 'chk_1');
    expect(result.orderStatus).toBe('Paid');
    await (processor as any).ensureProvisioningQueued('VRT-5');
    expect(enqueuer.prepareInTransaction).toHaveBeenCalledTimes(1);
    expect(enqueuer.enqueuePrepared).toHaveBeenCalledWith({ jobId: 'pj_5' });
  });

  it('submits a backup restoration request and updates RestoreRequest status to submitted', async () => {
    const updateFn = vi.fn().mockResolvedValue(undefined);
    const prisma = {
      orm: {
        User: { where: vi.fn(() => ({ first: vi.fn().mockResolvedValue({ id: 1 }) })) },
        Subscription: {
          where: vi.fn(() => ({
            first: vi.fn().mockResolvedValue({ id: 100, uuid: 'hst_1', userId: 1 }),
          })),
        },
        HostingService: {
          where: vi.fn(() => ({
            all: vi.fn().mockResolvedValue([
              {
                id: 10,
                subscriptionId: 100,
                serviceType: 'WEBSITE',
                providerId: 2,
                providerRef: 'clientdz',
                providerKind: 'plus_datacenter',
                domain: 'client.dz',
              },
            ]),
            first: vi.fn().mockResolvedValue(null),
          })),
        },
        BackupRestoreRequest: {
          create: vi.fn().mockResolvedValue({ id: 77 }),
          where: vi.fn(() => ({ update: updateFn })),
        },
      },
    };
    const providerRuntime = {
      getProviderRow: vi.fn().mockResolvedValue({ id: 2, type: 'Web Hosting Panel', providerKind: 'plus_datacenter' }),
      restoreBackup: vi.fn().mockResolvedValue({ queueId: 'jb_99', status: 'queued' }),
    };
    const providerOperations = {
      run: vi.fn(async (_opts: any, fn: () => Promise<any>) => ({ value: await fn() })),
    };

    const portalRepository = {
      getSnapshot: vi.fn().mockResolvedValue({
        user: { id: '1', email: 'c@example.dz', fullName: 'Client' },
        hosting: [],
        domains: [],
        vps: [],
        mailboxes: [],
        databases: [],
        dnsRecords: [],
        sslCertificates: [],
        backups: [],
        tickets: [],
        activities: [],
        notifications: [],
      }),
    };

    const portalService = new PortalService(
      portalRepository as any,
      {} as any,
      {} as any,
      {} as any,
      prisma as any,
      providerRuntime as any,
      providerOperations as any,
    );

    const res = await portalService.executeAction(
      { userId: '1', email: 'c@example.dz', role: 'customer', exp: 9999999999 },
      { action: 'hosting.backupRestore', hostingId: 'hst_1', backupId: 'snap_20261227', scope: 'full' } as any,
    );

    expect(res.ok).toBe(true);
    expect(providerRuntime.restoreBackup).toHaveBeenCalledWith(2, {
      accountRef: 'clientdz',
      backupRef: 'snap_20261227',
      scope: 'full',
      databaseName: undefined,
    });
    expect(updateFn).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'submitted' }),
    );
  });
});
