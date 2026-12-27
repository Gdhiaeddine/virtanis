import { Injectable, Logger } from '@nestjs/common';
import { Job, Worker } from 'bullmq';

import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { PrismaService } from '../../prisma/prisma.service.js';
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
    let subscriptionsExpired = 0;
    for (const subscription of subscriptions) {
      if (this.millisOf(subscription.renewsAt) >= cutoff) continue;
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
