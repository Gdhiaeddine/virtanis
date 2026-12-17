import { Injectable, Logger } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { InjectQueue } from '@nestjs/bullmq';

import { QUEUE_NAMES, type RenewalReminderJob } from '../queue.types.js';
import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { sendRenewalReminderEmail } from '../../lib/mailer.js';
import { createRedisConnection } from '../redis.connection.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

@Injectable()
export class RenewalReminderProcessor {
  private readonly logger = new Logger(RenewalReminderProcessor.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.RENEWAL_REMINDERS)
    private readonly queue: Queue,
    private readonly deadLetterProcessor: DeadLetterProcessor,
  ) {}

  /** Create a worker that processes renewal reminder jobs */
  createWorker(): Worker<RenewalReminderJob> {
    const worker = new Worker<RenewalReminderJob>(
      QUEUE_NAMES.RENEWAL_REMINDERS,
      async (job: Job<RenewalReminderJob>) => {
        this.logger.log(`Processing renewal reminder for ${job.data.serviceName} (${job.data.domainOrHost})`);

        await sendRenewalReminderEmail({
          to: job.data.email,
          customerName: job.data.fullName,
          serviceName: job.data.serviceName,
          domainOrHost: job.data.domainOrHost,
          renewsAt: job.data.renewsAt,
          amountDzd: job.data.amountDzd,
        });

        this.logger.log(`Renewal reminder sent to ${job.data.email}`);
        return { sent: true, email: job.data.email };
      },
      {
        connection: createRedisConnection(),
        concurrency: 5,
        limiter: { max: 10, duration: 60000 }, // Max 10 emails/minute
      },
    );

    // Handle permanent failures - move to DLQ after all retries exhausted
    worker.on('failed', async (job: Job<RenewalReminderJob> | undefined, error: Error) => {
      if (job && job.attemptsMade >= (job.opts.attempts ?? 3)) {
        this.logger.error(
          `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
        );
        await this.deadLetterProcessor.moveToDeadLetter(
          QUEUE_NAMES.RENEWAL_REMINDERS,
          job,
          error,
        );
      }
    });

    return worker;
  }

  /** Enqueue a renewal reminder job */
  async scheduleReminder(data: RenewalReminderJob, delayMs?: number): Promise<void> {
    await this.queue.add('send-reminder', data, {
      delay: delayMs ?? 0,
      jobId: `renewal-${data.serviceId}-${data.renewsAt}`,
    });
  }

  /** Enqueue multiple reminders */
  async scheduleBulkReminders(reminders: RenewalReminderJob[]): Promise<void> {
    const jobs = reminders.map((r) => ({
      name: 'send-reminder',
      data: r,
      opts: {
        jobId: `renewal-${r.serviceId}-${r.renewsAt}`,
      },
    }));
    await this.queue.addBulk(jobs);
  }
}