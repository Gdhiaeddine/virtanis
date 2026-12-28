import { Injectable, Logger, Optional } from '@nestjs/common';
import { Job, Worker } from 'bullmq';
import { Temporal } from 'temporal-polyfill';

import { errorMessageForLog, maskEmail } from '../../common/log-sanitizer.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  sendProvisionedWelcomeEmail,
  sendRenewalReminderEmail,
  sendProvisioningFailureEmail,
  sendDomainExpirationNotice,
  sendDomainExpiredNotice,
  sendBilingualTemplateEmail,
} from '../../lib/mailer.js';
import { createRedisConnection } from '../redis.connection.js';
import {
  QUEUE_NAMES,
  type EmailNotificationJob,
} from '../queue.types.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

/** Sends customer emails requested through the email-notifications queue. */
@Injectable()
export class EmailNotificationsProcessor {
  private readonly logger = new Logger(EmailNotificationsProcessor.name);

  constructor(
    private readonly deadLetterProcessor: DeadLetterProcessor,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  createWorker(): Worker<EmailNotificationJob> {
    const worker = new Worker<EmailNotificationJob>(
      QUEUE_NAMES.EMAIL_NOTIFICATIONS,
      async (job: Job<EmailNotificationJob>) => {
        const data = job.data;
        try {
          if (data.template === 'bilingual_template') {
            await sendBilingualTemplateEmail({
              to: data.to,
              template: data.data.templateKey as any,
              vars: data.data.vars,
              locale: data.data.locale as any,
              strict: true,
            });
          } else if (data.template === 'provisioned_welcome') {
            await sendProvisionedWelcomeEmail({
              to: data.to,
              customerName: data.data.customerName,
              orderId: data.data.orderId,
              planName: data.data.planName,
              domainOrHost: data.data.domainOrHost,
              ipAddress: data.data.ipAddress,
              nameservers: data.data.nameservers,
            });
          } else if (data.template === 'provisioning_failed') {
            await sendProvisioningFailureEmail({
              to: data.to,
              customerName: data.data.customerName,
              orderId: data.data.orderId,
              domainName: data.data.domainName,
              reason: data.data.reason,
              attempts: data.data.attempts,
            });
          } else if (data.template === 'domain_expiration') {
            if (data.data.noticeType === 'expired') {
              await sendDomainExpiredNotice({
                to: data.to,
                customerName: data.data.customerName,
                domainName: data.data.domainName,
                expiredAt: data.data.expiresAt,
                renewalPriceDzd: data.data.renewalPriceDzd,
              });
            } else {
              await sendDomainExpirationNotice({
                to: data.to,
                customerName: data.data.customerName,
                domainName: data.data.domainName,
                expiresAt: data.data.expiresAt,
                daysRemaining: data.data.daysRemaining,
                renewalPriceDzd: data.data.renewalPriceDzd,
                noticeType: data.data.noticeType,
              });
            }
          } else {
            await sendRenewalReminderEmail({
              to: data.to,
              customerName: data.data.customerName,
              serviceName: data.data.serviceName,
              domainOrHost: data.data.domainOrHost,
              renewsAt: data.data.renewsAt,
              amountDzd: data.data.amountDzd,
            });
          }
          if (this.prisma) {
            await this.prisma.orm.EmailLog.create({
              toEmail: data.to,
              fromEmail: process.env.BREVO_FROM_EMAIL?.trim() || 'onboarding@virtanis.net',
              subject: `${data.template}`,
              status: 'Sent',
              provider: 'brevo',
              sentAt: Temporal.Now.instant(),
              metadata: { dedupeKey: data.dedupeKey } as any,
            });
          }
          this.logger.log(
            `Sent ${data.template} notification to ${maskEmail(data.to)} (key ${data.dedupeKey})`,
          );
          return { sent: true, template: data.template, to: data.to };
        } catch (err) {
          if (this.prisma) {
            try {
              await this.prisma.orm.EmailLog.create({
                toEmail: data.to,
                fromEmail: process.env.BREVO_FROM_EMAIL?.trim() || 'onboarding@virtanis.net',
                subject: `${data.template}`,
                status: 'Failed',
                provider: 'brevo',
                errorMessage: errorMessageForLog(err).slice(0, 500),
                metadata: { dedupeKey: data.dedupeKey, payload: data } as any,
              });
            } catch {
              // Preserve original delivery error for BullMQ retry
            }
          }
          throw err;
        }
      },
      {
        connection: createRedisConnection(),
        concurrency: 5,
        limiter: { max: 20, duration: 60_000 },
      },
    );

    worker.on(
      'failed',
      async (job: Job<EmailNotificationJob> | undefined, error: Error) => {
        if (job && job.attemptsMade >= (job.opts.attempts ?? 5)) {
          this.logger.error(
            `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
          );
          await this.deadLetterProcessor.moveToDeadLetter(
            QUEUE_NAMES.EMAIL_NOTIFICATIONS,
            job,
            error,
          );
        }
      },
    );

    return worker;
  }
}
