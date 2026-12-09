import { Inject, Injectable } from '@nestjs/common';
import { HealthIndicatorService, HealthCheckAttempt } from '@nestjs/terminus';
import { Queue } from 'bullmq';
import { QUEUE_NAMES } from '@queue/queue.types.js';

@Injectable()
export class WorkerHealthIndicator {
  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    @Inject('BullQueue_renewal-reminders') private readonly renewalQueue: Queue,
    @Inject('BullQueue_suspend-services') private readonly suspendQueue: Queue,
    @Inject('BullQueue_provision-services') private readonly provisionQueue: Queue,
    @Inject('BullQueue_dns-sync') private readonly dnsQueue: Queue,
    @Inject('BullQueue_backup-verification') private readonly backupQueue: Queue,
  ) {}

  isHealthy(key: string): HealthCheckAttempt {
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        const queues = [
          { name: QUEUE_NAMES.RENEWAL_REMINDERS, queue: this.renewalQueue },
          { name: QUEUE_NAMES.SUSPEND_SERVICES, queue: this.suspendQueue },
          { name: QUEUE_NAMES.PROVISION_SERVICES, queue: this.provisionQueue },
          { name: QUEUE_NAMES.DNS_SYNC, queue: this.dnsQueue },
          { name: QUEUE_NAMES.BACKUP_VERIFICATION, queue: this.backupQueue },
        ];

        const results: Record<string, unknown> = {};

        for (const { name, queue } of queues) {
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

        return { queues: results };
      })
      // Explicit success data: Terminus deprecates using the value the attempt
      // function returns.
      .withSuccessData((data) => data)
      // Queue commands buffer while Redis is unreachable (BullMQ waits for the
      // connection instead of failing), so bound the check instead of hanging.
      .withTimeout('3s');
  }
}