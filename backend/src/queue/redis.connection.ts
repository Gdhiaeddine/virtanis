import Redis from 'ioredis';

/** Shared Redis connection for BullMQ */
export function createRedisConnection() {
  return new Redis.default({
    host: process.env.REDIS_HOST ?? 'localhost',
    port: Number(process.env.REDIS_PORT ?? 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: false,
  });
}

/** Default BullMQ worker options */
export function getDefaultWorkerOptions() {
  return {
    connection: createRedisConnection(),
    concurrency: 5,
  };
}