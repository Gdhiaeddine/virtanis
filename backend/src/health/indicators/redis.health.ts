import { Injectable, Logger } from '@nestjs/common';
import { HealthIndicatorService, HealthCheckAttempt } from '@nestjs/terminus';
import { Redis } from 'ioredis';
import { attachErrorHandler } from '../../common/error-events.js';

@Injectable()
export class RedisHealthIndicator {
  private readonly logger = new Logger(RedisHealthIndicator.name);
  private client: Redis | null = null;

  constructor(private readonly healthIndicatorService: HealthIndicatorService) {}

  private getClient(): Redis {
    if (!this.client) {
      this.client = new Redis({
        host: process.env.REDIS_HOST ?? 'localhost',
        port: Number(process.env.REDIS_PORT ?? 6379),
        password: process.env.REDIS_PASSWORD || undefined,
        maxRetriesPerRequest: 1,
        enableReadyCheck: true,
        lazyConnect: true,
        connectTimeout: 5000,
      });
      // The client keeps retrying in the background while Redis is down;
      // without a listener ioredis prints `[ioredis] Unhandled error event`
      // with a stack trace on every failed attempt.
      attachErrorHandler(this.client, 'redis-health', (line) =>
        this.logger.error(`Health client: ${line}`),
      );
    }
    return this.client;
  }

  isHealthy(key: string): HealthCheckAttempt {
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        const client = this.getClient();

        try {
          if (client.status === 'wait') {
            await client.connect();
          }

          const result = await client.ping();
          if (result !== 'PONG') {
            throw new Error('Redis ping failed');
          }

          const latency = await this.measureLatency(client);

          return {
            host: process.env.REDIS_HOST ?? 'localhost',
            port: Number(process.env.REDIS_PORT ?? 6379),
            status: client.status,
            latency,
          };
        } catch (error) {
          // Connection failed - Redis is down
          throw new Error(`Redis connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      })
      // Explicit success data: Terminus deprecates using the value the attempt
      // function returns.
      .withSuccessData((data) => data)
      // While Redis is down the client keeps retrying in the background, so
      // the attempt must not wait for it: time out and report `down`.
      .withTimeout('3s');
  }

  private async measureLatency(client: Redis): Promise<number> {
    const start = Date.now();
    await client.ping();
    return Date.now() - start;
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit();
    }
  }
}