import { Injectable, Logger } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { InjectQueue } from '@nestjs/bullmq';

import { QUEUE_NAMES, type BackupVerificationJob } from '../queue.types.js';
import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { PortalRepository } from '../../portal/portal.repository.js';
import { createRedisConnection } from '../redis.connection.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

@Injectable()
export class BackupVerificationProcessor {
  private readonly logger = new Logger(BackupVerificationProcessor.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.BACKUP_VERIFICATION)
    private readonly queue: Queue,
    private readonly portalRepository: PortalRepository,
    private readonly deadLetterProcessor: DeadLetterProcessor,
  ) {}

  /** Create a worker that processes backup verification jobs */
  createWorker(): Worker<BackupVerificationJob> {
    const worker = new Worker<BackupVerificationJob>(
      QUEUE_NAMES.BACKUP_VERIFICATION,
      async (job: Job<BackupVerificationJob>) => {
        const { backupId, customerId, serviceName } = job.data;
        this.logger.log(`Verifying backup ${backupId} for ${serviceName}`);

        // In a real implementation, this would:
        // 1. Check backup exists in provider storage
        // 2. Verify checksum/integrity
        // 3. Update backup status in portal

        const snap = await this.portalRepository.getSnapshot(customerId, 'demo@virtanis.com');
        const backup = snap.backups.find((b) => b.id === backupId);

        if (!backup) {
          throw new Error(`Backup ${backupId} not found`);
        }

        // Simulate verification
        await new Promise((resolve) => setTimeout(resolve, 100));

        backup.status = 'Available';
        backup.retentionUntil = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

        this.logger.log(`Backup ${backupId} verified successfully`);
        return { verified: true, backupId, status: 'Available' };
      },
      {
        connection: createRedisConnection(),
        concurrency: 5,
      },
    );

    // Handle permanent failures - move to DLQ after all retries exhausted
    worker.on('failed', async (job: Job<BackupVerificationJob> | undefined, error: Error) => {
      if (job && job.attemptsMade >= (job.opts.attempts ?? 3)) {
        this.logger.error(
          `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
        );
        await this.deadLetterProcessor.moveToDeadLetter(
          QUEUE_NAMES.BACKUP_VERIFICATION,
          job,
          error,
        );
      }
    });

    return worker;
  }

  /** Enqueue a backup verification job */
  async scheduleVerification(data: BackupVerificationJob): Promise<void> {
    await this.queue.add('backup-verification', data, {
      jobId: `backup-verify-${data.backupId}`,
    });
  }
}