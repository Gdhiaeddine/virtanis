import { Injectable, Logger, Optional } from '@nestjs/common';
import { Job, Worker } from 'bullmq';
import { Temporal } from 'temporal-polyfill';

import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { QueueProducerService } from '../queue.producers.js';
import { createRedisConnection } from '../redis.connection.js';
import {
  QUEUE_NAMES,
  type ExpirationHandlingJob,
} from '../queue.types.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

const DEFAULT_GRACE_DAYS = 7;

/**
 * Expiration sweep for services past their renewal date.
 *
 * Services are only expired once the configured grace period has elapsed
 * (the same `AdminSetting.gracePeriodDays` used by billing). Marking them
 * `Expired` keeps the provider account intact so a late payment can still be
 * restored through the suspension/unsuspend workflow.
 */
@Injectable()
export class ExpirationHandlingProcessor {
  private readonly logger = new Logger(ExpirationHandlingProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly deadLetterProcessor: DeadLetterProcessor,
    @Optional() private readonly queueProducer?: QueueProducerService,
  ) {}

  createWorker(): Worker<ExpirationHandlingJob> {
    const worker = new Worker<ExpirationHandlingJob>(
      QUEUE_NAMES.EXPIRATION_HANDLING,
      async (job: Job<ExpirationHandlingJob>) => this.sweep(),
      {
        connection: createRedisConnection(),
        concurrency: 1,
      },
    );

    worker.on(
      'failed',
      async (job: Job<ExpirationHandlingJob> | undefined, error: Error) => {
        if (job && job.attemptsMade >= (job.opts.attempts ?? 3)) {
          this.logger.error(
            `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
          );
          await this.deadLetterProcessor.moveToDeadLetter(
            QUEUE_NAMES.EXPIRATION_HANDLING,
            job,
            error,
          );
        }
      },
    );

    return worker;
  }

  private async sweep(): Promise<{
    subscriptionsExpired: number;
    vpsExpired: number;
  }> {
    const setting = await this.prisma.orm.AdminSetting.where({ id: 1 }).first();
    const graceDays = Math.max(
      0,
      Number(setting?.gracePeriodDays ?? DEFAULT_GRACE_DAYS),
    );
    const cutoff = Date.now() - graceDays * 86_400_000;

    const subscriptions = await this.prisma.orm.Subscription.where({
      status: 'Active',
    }).all();
    const nowMs = Date.now();
    let subscriptionsExpired = 0;
    for (const subscription of subscriptions) {
      const renewsMs = this.millisOf(subscription.renewsAt);
      if (!Number.isFinite(renewsMs)) continue;

      // Within grace period: notify customer before suspension
      if (renewsMs < nowMs && renewsMs >= cutoff) {
        if (this.queueProducer && subscription.userId) {
          const user = await this.prisma.orm.User.where({
            id: subscription.userId,
          }).first();
          if (user) {
            await this.queueProducer.enqueueEmail({
              template: 'renewal_reminder',
              to: user.email,
              dedupeKey: `pre-suspend-${subscription.uuid}-${new Date(renewsMs).toISOString().slice(0, 10)}`,
              data: {
                customerName: user.fullName ?? user.email,
                serviceName: `${subscription.planName} (Grace Period Warning)`,
                domainOrHost: subscription.domain,
                renewsAt: new Date(renewsMs).toISOString().slice(0, 10),
                amountDzd: Number(subscription.priceDzd ?? 0),
              },
            });
          }
        }
        continue;
      }

      if (renewsMs >= cutoff) continue;

      // Past grace period: mark Expired (never auto-terminate) and queue suspension
      await this.prisma.orm.Subscription.where({ id: subscription.id }).update({
        status: 'Expired',
        updatedAt: new Date(),
      });
      const services = await this.prisma.orm.HostingService.where({
        subscriptionId: subscription.id,
      }).all();
      for (const service of services) {
        if (service.status === 'Expired') continue;
        await this.prisma.orm.HostingService.where({ id: service.id }).update({
          status: 'Expired',
        });
        if (this.queueProducer && service.providerRef) {
          const suspJob = await this.prisma.orm.SuspensionJob.create({
            subscriptionId: subscription.id,
            serviceType: 'HOSTING',
            reason: 'Expired',
            scheduledAt: Temporal.Now.instant(),
            status: 'Pending',
          });
          await this.queueProducer.scheduleSuspend({
            suspensionJobId: suspJob.id,
            subscriptionId: subscription.id,
            username: service.providerRef,
            serviceType: 'hosting',
            reason: `Grace period (${graceDays}d) elapsed after expiration`,
          });
        }
      }
      subscriptionsExpired += 1;
    }

    const vpsServers = await this.prisma.orm.VpsServer.where({
      status: 'Active',
    }).all();
    let vpsExpired = 0;
    for (const vps of vpsServers) {
      if (this.millisOf(vps.renewsAt) >= cutoff) continue;
      await this.prisma.orm.VpsServer.where({ id: vps.id }).update({
        status: 'Expired',
        updatedAt: new Date(),
      });
      vpsExpired += 1;
    }

    if (subscriptionsExpired > 0 || vpsExpired > 0) {
      this.logger.log(
        `Expiration sweep marked ${subscriptionsExpired} subscription(s) and ${vpsExpired} VPS server(s) Expired ` +
          `(grace ${graceDays}d)`,
      );
    }
    return { subscriptionsExpired, vpsExpired };
  }

  private millisOf(value: unknown): number {
    if (value && typeof value === 'object' && 'epochMilliseconds' in value) {
      return Number((value as { epochMilliseconds: unknown }).epochMilliseconds);
    }
    const parsed = new Date(value as string | number | Date).getTime();
    return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
  }
}
