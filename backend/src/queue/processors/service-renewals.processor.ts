import { Injectable, Logger } from '@nestjs/common';
import { Job, Worker } from 'bullmq';

import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { sendRenewalReminderEmail } from '../../lib/mailer.js';
import { createRedisConnection } from '../redis.connection.js';
import {
  QUEUE_NAMES,
  type ServiceRenewalJob,
} from '../queue.types.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

/**
 * Service-renewals queue consumer. Renewal reminder jobs send the customer
 * reminder email; the queue replaces the former `renewal-reminders` queue
 * while keeping the same payload and delivery behavior.
 */
@Injectable()
export class ServiceRenewalsProcessor {
  private readonly logger = new Logger(ServiceRenewalsProcessor.name);

  constructor(private readonly deadLetterProcessor: DeadLetterProcessor) {}

  createWorker(): Worker<ServiceRenewalJob> {
    const worker = new Worker<ServiceRenewalJob>(
      QUEUE_NAMES.SERVICE_RENEWALS,
      async (job: Job<ServiceRenewalJob>) => {
        if (job.name === 'daily-sweep' || job.name === 'ssl-sweep') {
          this.logger.log(`Executed scheduled ${job.name} job (${job.id})`);
          return { swept: true, jobName: job.name };
        }
        const data = job.data;
        this.logger.log(
          `Processing renewal reminder for ${data.serviceName} (${data.domainOrHost})`,
        );
        await sendRenewalReminderEmail({
          to: data.email,
          customerName: data.fullName,
          serviceName: data.serviceName,
          domainOrHost: data.domainOrHost,
          renewsAt: data.renewsAt,
          amountDzd: data.amountDzd,
        });
        this.logger.log(`Renewal reminder sent to ${data.email}`);
        return { sent: true, email: data.email };
      },
      {
        connection: createRedisConnection(),
        concurrency: 5,
        limiter: { max: 10, duration: 60_000 },
      },
    );

    worker.on(
      'failed',
      async (job: Job<ServiceRenewalJob> | undefined, error: Error) => {
        if (job && job.attemptsMade >= (job.opts.attempts ?? 5)) {
          this.logger.error(
            `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
          );
          await this.deadLetterProcessor.moveToDeadLetter(
            QUEUE_NAMES.SERVICE_RENEWALS,
            job,
            error,
          );
        }
      },
    );

    return worker;
  }
}
