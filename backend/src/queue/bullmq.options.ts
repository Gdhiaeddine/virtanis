import type { BullRootModuleOptions } from '@nestjs/bullmq';

/**
 * BullMQ module options shared by the API (`QueueModule`) and the worker app
 * (`QueueProcessorsModule`) so both processes behave the same against Redis.
 */
export function bullmqModuleOptions(): BullRootModuleOptions {
  return {
    connection: {
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
      password: process.env.REDIS_PASSWORD || undefined,
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: false,
      // Reconnect with capped backoff instead of ioredis' default fast retry
      // loop: while Redis is unreachable every failed attempt re-emits an
      // `error` event, and a ~2s retry loop turns an outage into thousands of
      // log lines. This backs off to at most one attempt per 30s.
      retryStrategy: (times: number) => Math.min(times * 1000, 30_000),
    },
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5000,
      },
      removeOnComplete: 100,
      removeOnFail: 50,
    },
  };
}
