import { Inject, Injectable } from '@nestjs/common';
import { HealthIndicatorService, HealthCheckAttempt } from '@nestjs/terminus';

import {
  QUEUE_REGISTRY,
  type QueueRegistry,
} from '../../queue/queue.registry.js';
import { PRIMARY_QUEUES } from '../../queue/queue.types.js';
import { createRedisConnection } from '../../queue/redis.connection.js';
import { attachErrorHandler } from '../../common/error-events.js';

@Injectable()
export class WorkerHealthIndicator {
  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    @Inject(QUEUE_REGISTRY)
    private readonly queueRegistry: QueueRegistry,
  ) {}

  isHealthy(key: string): HealthCheckAttempt {
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        const results: Record<string, unknown> = {};

        for (const { name } of PRIMARY_QUEUES) {
          const queue = this.queueRegistry.get(name);
          if (!queue) {
            results[name] = {
              status: 'unhealthy',
              error: 'Queue is not registered',
            };
            continue;
          }
          try {
            const [waiting, active, completed, failed, delayed] = await Promise.all([
              queue.getWaitingCount(),
              queue.getActiveCount(),
              queue.getCompletedCount(),
              queue.getFailedCount(),
              queue.getDelayedCount(),
            ]);

            results[name] = {
              status: 'healthy',
              waiting,
              active,
              completed,
              failed,
              delayed,
            };
          } catch (error) {
            results[name] = {
              status: 'unhealthy',
              error: error instanceof Error ? error.message : 'Unknown error',
            };
          }
        }

        let workerHeartbeat: string | null = null;
        const client = createRedisConnection();
        attachErrorHandler(client, 'worker-health', () => {});
        try {
          workerHeartbeat = await client.get('virtanis:worker:heartbeat');
        } catch {
          workerHeartbeat = null;
        } finally {
          await client.quit().catch(() => {});
        }

        return {
          workerProcessAlive: Boolean(workerHeartbeat),
          workerHeartbeat,
          queues: results,
        };
      })
      // Explicit success data: Terminus deprecates using the value the attempt
      // function returns.
      .withSuccessData((data) => data)
      // Queue commands buffer while Redis is unreachable (BullMQ waits for the
      // connection instead of failing), so bound the check instead of hanging.
      .withTimeout('3s');
  }
}
