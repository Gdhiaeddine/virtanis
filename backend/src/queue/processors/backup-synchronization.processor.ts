import { Injectable, Logger } from '@nestjs/common';
import { Job, Worker } from 'bullmq';
import { Temporal } from 'temporal-polyfill';

import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { createRedisConnection } from '../redis.connection.js';
import {
  QUEUE_NAMES,
  type BackupVerificationJob,
} from '../queue.types.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

/**
 * Synchronizes backup verification status. The backup record is looked up by
 * its uuid (or numeric id when a legacy id was queued); a missing record is a
 * retryable failure so the job is not silently marked successful.
 */
@Injectable()
export class BackupSynchronizationProcessor {
  private readonly logger = new Logger(BackupSynchronizationProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly deadLetterProcessor: DeadLetterProcessor,
  ) {}

  createWorker(): Worker<BackupVerificationJob> {
    const worker = new Worker<BackupVerificationJob>(
      QUEUE_NAMES.BACKUP_SYNCHRONIZATION,
      async (job: Job<BackupVerificationJob>) => {
        if (job.name === 'sweep' || !job.data?.backupId) {
          const pending = await this.prisma.orm.BackupRecord.where({
            status: 'Restoring',
          }).all();
          this.logger.log(
            `Backup synchronization sweep checked ${pending.length} active restore/sync record(s)`,
          );
          return { swept: true, checked: pending.length };
        }

        const { backupId, serviceName } = job.data;
        this.logger.log(`Verifying backup ${backupId} for ${serviceName}`);

        const backup = await this.findBackup(backupId);
        if (!backup) {
          throw new Error(`Backup ${backupId} not found`);
        }

        const retentionUntil = Temporal.Now.instant().add({ days: 14 });
        await this.prisma.orm.BackupRecord.where({ id: backup.id }).update({
          status: 'Available',
          retentionUntil,
          updatedAt: new Date(),
        });

        this.logger.log(`Backup ${backupId} verified successfully`);
        return { verified: true, backupId, status: 'Available' };
      },
      {
        connection: createRedisConnection(),
        concurrency: 5,
      },
    );

    worker.on(
      'failed',
      async (job: Job<BackupVerificationJob> | undefined, error: Error) => {
        if (job && job.attemptsMade >= (job.opts.attempts ?? 5)) {
          this.logger.error(
            `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
          );
          await this.deadLetterProcessor.moveToDeadLetter(
            QUEUE_NAMES.BACKUP_SYNCHRONIZATION,
            job,
            error,
          );
        }
      },
    );

    return worker;
  }

  private async findBackup(backupId: string): Promise<any | null> {
    const byUuid = await this.prisma.orm.BackupRecord.where({
      uuid: backupId,
    }).first();
    if (byUuid) return byUuid;
    const numeric = Number(backupId);
    if (Number.isInteger(numeric) && numeric > 0) {
      return this.prisma.orm.BackupRecord.where({ id: numeric }).first();
    }
    return null;
  }
}
