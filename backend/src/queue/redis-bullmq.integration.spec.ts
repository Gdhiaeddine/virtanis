import { afterAll, describe, expect, it } from 'vitest';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { createRedisConnection } from './redis.connection.js';

const REDIS_HOST = process.env.REDIS_HOST ?? '127.0.0.1';
const REDIS_PORT = Number(process.env.REDIS_PORT ?? 6379);

async function isRedisReachable(): Promise<boolean> {
  const probe = new Redis({
    host: REDIS_HOST,
    port: REDIS_PORT,
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: 1,
    connectTimeout: 1000,
    lazyConnect: true,
  });
  probe.on('error', () => {});
  try {
    await probe.connect();
    const pong = await probe.ping();
    return pong === 'PONG';
  } catch {
    return false;
  } finally {
    probe.disconnect();
  }
}

const redisAvailable = await isRedisReachable();

describe.skipIf(!redisAvailable)('Redis & BullMQ live integration', () => {
  const testKey = `virtanis:it:${Date.now()}`;
  const queueName = `virtanis_it_queue_${Date.now()}`;
  const client = new Redis({
    host: REDIS_HOST,
    port: REDIS_PORT,
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
  });

  afterAll(async () => {
    await client.del(testKey).catch(() => undefined);
    client.disconnect();
  });

  it('connects to Redis, responds to PING, and persists/reads/deletes keys', async () => {
    expect(await client.ping()).toBe('PONG');
    await client.set(testKey, 'ok', 'EX', 30);
    expect(await client.get(testKey)).toBe('ok');
    expect(await client.del(testKey)).toBe(1);
  });

  it('enqueues and processes a BullMQ job end-to-end via Queue and Worker', async () => {
    const queueConnection = createRedisConnection();
    const workerConnection = createRedisConnection();
    const queue = new Queue(queueName, { connection: queueConnection });

    let processedPayload: Record<string, unknown> | null = null;
    const worker = new Worker(
      queueName,
      async (job) => {
        processedPayload = job.data as Record<string, unknown>;
        return { processed: true, orderId: job.data.orderId };
      },
      { connection: workerConnection },
    );

    try {
      const completedPromise = new Promise<unknown>((resolve, reject) => {
        worker.on('completed', (_job, result) => resolve(result));
        worker.on('failed', (_job, err) => reject(err));
      });

      const job = await queue.add('integration-test-job', {
        orderId: 'VRT-IT-9001',
        type: 'hosting',
      });
      expect(job.id).toBeTruthy();

      const result = await completedPromise;
      expect(result).toEqual({ processed: true, orderId: 'VRT-IT-9001' });
      expect(processedPayload).toEqual({ orderId: 'VRT-IT-9001', type: 'hosting' });
    } finally {
      await worker.close();
      await queue.obliterate({ force: true }).catch(() => undefined);
      await queue.close();
      workerConnection.disconnect();
      queueConnection.disconnect();
    }
  });
});
