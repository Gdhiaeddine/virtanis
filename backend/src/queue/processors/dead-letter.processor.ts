import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { InjectQueue } from '@nestjs/bullmq';

import { QUEUE_NAMES, type DeadLetterJob, type QueueName } from '../queue.types.js';
import {
  errorMessageForLog,
  redactSecrets,
} from '../../common/log-sanitizer.js';
import { createRedisConnection } from '../redis.connection.js';

interface PrimaryQueueConfig {
  name: QueueName;
  dlqName: QueueName;
}

/** Maps each primary queue to its DLQ */
const PRIMARY_TO_DLQ: PrimaryQueueConfig[] = [
  { name: QUEUE_NAMES.RENEWAL_REMINDERS, dlqName: QUEUE_NAMES.RENEWAL_REMINDERS_DLQ },
  { name: QUEUE_NAMES.SUSPEND_SERVICES, dlqName: QUEUE_NAMES.SUSPEND_SERVICES_DLQ },
  { name: QUEUE_NAMES.PROVISION_SERVICES, dlqName: QUEUE_NAMES.PROVISION_SERVICES_DLQ },
  { name: QUEUE_NAMES.DNS_SYNC, dlqName: QUEUE_NAMES.DNS_SYNC_DLQ },
  { name: QUEUE_NAMES.BACKUP_VERIFICATION, dlqName: QUEUE_NAMES.BACKUP_VERIFICATION_DLQ },
];

@Injectable()
export class DeadLetterProcessor implements OnModuleInit {
  private readonly logger = new Logger(DeadLetterProcessor.name);
  private readonly queues: Map<string, Queue> = new Map();
  private readonly dlqWorkers: Worker[] = [];

  constructor(
    @InjectQueue(QUEUE_NAMES.RENEWAL_REMINDERS)
    private readonly renewalReminders: Queue,
    @InjectQueue(QUEUE_NAMES.SUSPEND_SERVICES)
    private readonly suspendServices: Queue,
    @InjectQueue(QUEUE_NAMES.PROVISION_SERVICES)
    private readonly provisionServices: Queue,
    @InjectQueue(QUEUE_NAMES.DNS_SYNC)
    private readonly dnsSync: Queue,
    @InjectQueue(QUEUE_NAMES.BACKUP_VERIFICATION)
    private readonly backupVerification: Queue,
    @InjectQueue(QUEUE_NAMES.RENEWAL_REMINDERS_DLQ)
    private readonly renewalRemindersDlq: Queue,
    @InjectQueue(QUEUE_NAMES.SUSPEND_SERVICES_DLQ)
    private readonly suspendServicesDlq: Queue,
    @InjectQueue(QUEUE_NAMES.PROVISION_SERVICES_DLQ)
    private readonly provisionServicesDlq: Queue,
    @InjectQueue(QUEUE_NAMES.DNS_SYNC_DLQ)
    private readonly dnsSyncDlq: Queue,
    @InjectQueue(QUEUE_NAMES.BACKUP_VERIFICATION_DLQ)
    private readonly backupVerificationDlq: Queue,
  ) {
    // Store queue references for easy access
    this.queues.set(QUEUE_NAMES.RENEWAL_REMINDERS, this.renewalReminders);
    this.queues.set(QUEUE_NAMES.SUSPEND_SERVICES, this.suspendServices);
    this.queues.set(QUEUE_NAMES.PROVISION_SERVICES, this.provisionServices);
    this.queues.set(QUEUE_NAMES.DNS_SYNC, this.dnsSync);
    this.queues.set(QUEUE_NAMES.BACKUP_VERIFICATION, this.backupVerification);
    this.queues.set(QUEUE_NAMES.RENEWAL_REMINDERS_DLQ, this.renewalRemindersDlq);
    this.queues.set(QUEUE_NAMES.SUSPEND_SERVICES_DLQ, this.suspendServicesDlq);
    this.queues.set(QUEUE_NAMES.PROVISION_SERVICES_DLQ, this.provisionServicesDlq);
    this.queues.set(QUEUE_NAMES.DNS_SYNC_DLQ, this.dnsSyncDlq);
    this.queues.set(QUEUE_NAMES.BACKUP_VERIFICATION_DLQ, this.backupVerificationDlq);
  }

  async onModuleInit(): Promise<void> {
    // Create DLQ workers that simply log and retain failed jobs for inspection
    for (const { dlqName } of PRIMARY_TO_DLQ) {
      const worker = this.createDlqWorker(dlqName);
      this.dlqWorkers.push(worker);
    }
    this.logger.log(`Dead Letter Processor initialized for ${PRIMARY_TO_DLQ.length} queues`);
  }

  private createDlqWorker(queueName: string): Worker {
    return new Worker<DeadLetterJob>(
      queueName,
      async (job: Job<DeadLetterJob>) => {
        // DLQ jobs are retained for inspection - no automatic processing
        // We just log the failure details for visibility
        this.logger.error(
          `💀 DEAD LETTER [${queueName}] Job ${job.data.originalJobId} ` +
          `from ${job.data.originalQueue} failed after ${job.data.attemptsMade} attempts: ${redactSecrets(job.data.failureReason)}`,
        );
        if (job.data.stackTrace) {
          this.logger.debug(`Stack trace: ${redactSecrets(job.data.stackTrace)}`);
        }
        // Return success to mark DLQ job as completed (retained due to removeOnComplete)
        return { inspected: true, at: new Date().toISOString() };
      },
      {
        connection: createRedisConnection(),
        concurrency: 1,
      },
    );
  }

  /**
   * Call this from primary queue workers when a job fails permanently
   * (after all retries exhausted). Moves job to DLQ with failure metadata.
   */
  async moveToDeadLetter<T>(
    primaryQueueName: QueueName,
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
        // Keep DLQ jobs for 30 days for inspection
        removeOnComplete: 1000,
        removeOnFail: 1000,
      });
      this.logger.warn(
        `Moved failed job ${failedJob.id} from ${primaryQueueName} to DLQ ${config.dlqName} (attempts: ${failedJob.attemptsMade})`,
      );
    } catch (dlqError) {
      this.logger.error(
        `Failed to move job ${failedJob.id} to DLQ: ${errorMessageForLog(dlqError)}`,
      );
    }
  }

  /** Get a queue by name */
  private getQueue(name: string): Queue {
    const queue = this.queues.get(name);
    if (!queue) {
      throw new Error(`Queue ${name} not found`);
    }
    return queue;
  }

  /** Get DLQ stats for admin monitoring */
  async getDlqStats(): Promise<Record<string, { waiting: number; active: number; completed: number; failed: number }>> {
    const stats: Record<string, { waiting: number; active: number; completed: number; failed: number }> = {};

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

  /** Get failed jobs from a DLQ for inspection */
  async getDlqJobs(queueName: QueueName, limit = 50): Promise<Array<{ id: string; data: DeadLetterJob; timestamp: number }>> {
    const dlqConfig = PRIMARY_TO_DLQ.find((c) => c.name === queueName || c.dlqName === queueName);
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

  /** Retry a specific DLQ job by re-adding to primary queue */
  async retryDlqJob(primaryQueueName: QueueName, dlqJobId: string): Promise<void> {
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

    // Re-add to primary queue with fresh attempts
    await primaryQueue.add(`retry-${primaryQueueName}`, dlqData.originalData, {
      jobId: `retry-${dlqData.originalJobId}-${Date.now()}`,
      attempts: 5,
      backoff: { type: 'exponential', delay: 10000 },
    });

    // Remove from DLQ
    await job.remove();
    this.logger.log(`Retried DLQ job ${dlqJobId} back to ${primaryQueueName}`);
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.dlqWorkers.map((w) => w.close()));
  }
}