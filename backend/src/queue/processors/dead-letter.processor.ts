import { Inject, Injectable, Logger } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';

import {
  PRIMARY_QUEUES,
  type DeadLetterJob,
  type QueueName,
  type PrimaryQueueName,
} from '../queue.types.js';
import {
  errorMessageForLog,
  redactSecrets,
} from '../../common/log-sanitizer.js';
import { createRedisConnection } from '../redis.connection.js';
import {
  QUEUE_REGISTRY,
  type QueueRegistry,
} from '../queue.registry.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { QueueProducerService } from '../queue.producers.js';
import { sendProvisioningFailureEmail } from '../../lib/mailer.js';

/** Maps each primary queue to its DLQ, derived from the canonical catalog. */
const PRIMARY_TO_DLQ: ReadonlyArray<{
  name: PrimaryQueueName;
  dlqName: QueueName;
}> = PRIMARY_QUEUES.map((entry) => ({
  name: entry.name,
  dlqName: entry.dlqName,
}));

@Injectable()
export class DeadLetterProcessor {
  private readonly logger = new Logger(DeadLetterProcessor.name);
  private readonly dlqWorkers: Worker[] = [];

  constructor(
    @Inject(QUEUE_REGISTRY)
    private readonly queues: QueueRegistry,
    private readonly prisma: PrismaService,
    private readonly queueProducer: QueueProducerService,
  ) {}

  /**
   * Starts the lightweight DLQ consumers. Called only by the worker bootstrap;
   * the API process uses `moveToDeadLetter`/admin inspection without ever
   * starting a consumer that could drain jobs in the wrong process.
   */
  startDlqWorkers(): Worker[] {
    if (this.dlqWorkers.length > 0) return this.dlqWorkers;
    for (const { dlqName } of PRIMARY_TO_DLQ) {
      this.dlqWorkers.push(this.createDlqWorker(dlqName));
    }
    this.logger.log(
      `Dead Letter Processor initialized for ${PRIMARY_TO_DLQ.length} queues`,
    );
    return this.dlqWorkers;
  }

  private createDlqWorker(queueName: QueueName): Worker {
    return new Worker<DeadLetterJob>(
      queueName,
      async (job: Job<DeadLetterJob>) => {
        // DLQ jobs are retained for inspection - no automatic processing.
        this.logger.error(
          `DEAD LETTER [${queueName}] Job ${job.data.originalJobId} ` +
            `from ${job.data.originalQueue} failed after ${job.data.attemptsMade} attempts: ${redactSecrets(job.data.failureReason)}`,
        );
        if (job.data.stackTrace) {
          this.logger.debug(`Stack trace: ${redactSecrets(job.data.stackTrace)}`);
        }
        return { inspected: true, at: new Date().toISOString() };
      },
      {
        connection: createRedisConnection(),
        concurrency: 1,
      },
    );
  }

  /**
   * Moves a permanently failed primary job to its dead-letter queue with
   * failure metadata.
   */
  async moveToDeadLetter<T>(
    primaryQueueName: PrimaryQueueName,
    failedJob: Job<T>,
    error: Error,
  ): Promise<void> {
    const config = PRIMARY_TO_DLQ.find((c) => c.name === primaryQueueName);
    if (!config) {
      this.logger.warn(`No DLQ configured for queue ${primaryQueueName}`);
      return;
    }

    const dlq = this.getQueue(config.dlqName);
    const dlqJobId = `dlq-${primaryQueueName}-${failedJob.id}-${Date.now()}`;

    const dlqPayload: DeadLetterJob<T> = {
      originalQueue: primaryQueueName,
      originalJobId: failedJob.id ?? 'unknown',
      originalData: failedJob.data,
      failureReason: errorMessageForLog(error),
      failedAt: new Date().toISOString(),
      attemptsMade: failedJob.attemptsMade,
      stackTrace: error.stack ? redactSecrets(error.stack) : undefined,
    };

    try {
      await dlq.add(`dead-letter-${primaryQueueName}`, dlqPayload, {
        jobId: dlqJobId,
        // Keep DLQ jobs for inspection.
        removeOnComplete: 1000,
        removeOnFail: 1000,
      });
      this.logger.warn(
        `Moved failed job ${failedJob.id} from ${primaryQueueName} to DLQ ${config.dlqName} (attempts: ${failedJob.attemptsMade})`,
      );

      // Record a service event and notify administrators of the permanent
      // failure. Provisioning jobs carry orderId/provisioningJobId in their
      // payload; other queues only get the event record.
      await this.recordPermanentFailure(primaryQueueName, failedJob, error);
    } catch (dlqError) {
      this.logger.error(
        `Failed to move job ${failedJob.id} to DLQ: ${errorMessageForLog(dlqError)}`,
      );
    }
  }

  /** Get a queue by name. */
  private getQueue(name: QueueName): Queue {
    const queue = this.queues.get(name);
    if (!queue) {
      throw new Error(`Queue ${name} not found`);
    }
    return queue;
  }

  /** Get DLQ stats for admin monitoring. */
  async getDlqStats(): Promise<
    Record<
      string,
      { waiting: number; active: number; completed: number; failed: number }
    >
  > {
    const stats: Record<
      string,
      { waiting: number; active: number; completed: number; failed: number }
    > = {};

    for (const { dlqName } of PRIMARY_TO_DLQ) {
      const queue = this.getQueue(dlqName);
      const [waiting, active, completed, failed] = await Promise.all([
        queue.getWaitingCount(),
        queue.getActiveCount(),
        queue.getCompletedCount(),
        queue.getFailedCount(),
      ]);
      stats[dlqName] = { waiting, active, completed, failed };
    }

    return stats;
  }

  /** Get failed jobs from a DLQ for inspection. */
  async getDlqJobs(
    queueName: QueueName,
    limit = 50,
  ): Promise<Array<{ id: string; data: DeadLetterJob; timestamp: number }>> {
    const dlqConfig = PRIMARY_TO_DLQ.find(
      (c) => c.name === queueName || c.dlqName === queueName,
    );
    if (!dlqConfig) {
      throw new Error(`No DLQ found for queue ${queueName}`);
    }

    const dlq = this.getQueue(dlqConfig.dlqName);
    const jobs = await dlq.getJobs(['completed', 'failed'], 0, limit - 1);
    return jobs.map((job) => ({
      id: job.id ?? 'unknown',
      data: job.data as DeadLetterJob,
      timestamp: job.timestamp,
    }));
  }

  /** Retry a specific DLQ job by re-adding it to its primary queue. */
  async retryDlqJob(
    primaryQueueName: PrimaryQueueName,
    dlqJobId: string,
  ): Promise<void> {
    const config = PRIMARY_TO_DLQ.find((c) => c.name === primaryQueueName);
    if (!config) {
      throw new Error(`No DLQ configured for queue ${primaryQueueName}`);
    }

    const dlq = this.getQueue(config.dlqName);
    const job = await dlq.getJob(dlqJobId);
    if (!job) {
      throw new Error(`DLQ job ${dlqJobId} not found in ${config.dlqName}`);
    }

    const primaryQueue = this.getQueue(primaryQueueName);
    const dlqData = job.data as DeadLetterJob;

    await primaryQueue.add(`retry-${primaryQueueName}`, dlqData.originalData, {
      jobId: `retry-${dlqData.originalJobId}-${Date.now()}`,
      attempts: 5,
      backoff: { type: 'exponential', delay: 10000 },
    });

    await job.remove();
    this.logger.log(`Retried DLQ job ${dlqJobId} back to ${primaryQueueName}`);
  }

  /**
   * Records a permanent failure as a `ServiceEvent` and notifies
   * administrators. For provisioning jobs this includes the order context
   * so support can investigate and retry manually.
   */
  private async recordPermanentFailure(
    primaryQueueName: PrimaryQueueName,
    failedJob: Job<unknown>,
    error: Error,
  ): Promise<void> {
    const data = failedJob.data as Record<string, unknown> | undefined;
    const orderId = data?.orderId ? String(data.orderId) : undefined;
    const provisioningJobId = data?.provisioningJobId
      ? Number(data.provisioningJobId)
      : undefined;

    try {
      await this.prisma.orm.ServiceEvent.create({
        eventType: 'PROVISIONING_FAILED',
        title: `Provisioning failed: ${primaryQueueName}`,
        description: `Job ${failedJob.id} from ${primaryQueueName} failed permanently after ${failedJob.attemptsMade} attempts.`,
        severity: 'Error',
        source: 'System',
        providerRef: orderId ?? undefined,
        metadata: {
          queue: primaryQueueName,
          jobId: failedJob.id,
          attemptsMade: failedJob.attemptsMade,
          failureReason: errorMessageForLog(error).slice(0, 1000),
          orderId,
          provisioningJobId,
          originalData: data,
        } as any,
        userId: undefined,
      } as any);
    } catch (eventError) {
      this.logger.error(
        `Failed to record service event for dead-lettered job ${failedJob.id}: ${errorMessageForLog(eventError)}`,
      );
    }

    // Notify administrators of provisioning failures via the email queue.
    if (orderId && provisioningJobId !== undefined) {
      try {
        await this.queueProducer.enqueueEmail({
          template: 'provisioning_failed',
          to: process.env.SUPPORT_NOTIFICATION_EMAIL ?? 'guettafdhiaeddine@gmail.com',
          dedupeKey: `provisioning-failed-${orderId}`,
          data: {
            customerName: 'Customer',
            orderId,
            domainName: String(data?.domainName ?? ''),
            reason: errorMessageForLog(error).slice(0, 500),
            attempts: failedJob.attemptsMade,
          },
        });
      } catch (emailError) {
        this.logger.error(
          `Failed to enqueue failure notification for job ${failedJob.id}: ${errorMessageForLog(emailError)}`,
        );
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    const workers = this.dlqWorkers.splice(0);
    await Promise.all(workers.map((w) => w.close()));
  }
}
