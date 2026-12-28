import { Injectable, Logger } from '@nestjs/common';
import { Job, Worker } from 'bullmq';

import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { pickOrm } from '../../prisma/orm.js';
import {
  ProvisioningEnqueuer,
  provisioningInputFromOrder,
} from '../../provision/provisioning-enqueuer.service.js';
import { WebhooksService } from '../../webhooks/webhooks.service.js';
import { createRedisConnection } from '../redis.connection.js';
import {
  QUEUE_NAMES,
  type PaymentReconciliationJob,
} from '../queue.types.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

/**
 * Reconciles local payment state against the payment gateway.
 *
 * A sweep looks at pending payments that carry a gateway checkout reference
 * and asks Chargily for the authoritative status. When reconciliation flips an
 * order to `Paid` and no live provisioning job exists yet, the transactional
 * outbox is written and dispatched through the same enqueuer used by the
 * webhook and admin approval paths.
 */
@Injectable()
export class PaymentReconciliationProcessor {
  private readonly logger = new Logger(PaymentReconciliationProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly webhooks: WebhooksService,
    private readonly enqueuer: ProvisioningEnqueuer,
    private readonly deadLetterProcessor: DeadLetterProcessor,
  ) {}

  createWorker(): Worker<PaymentReconciliationJob> {
    const worker = new Worker<PaymentReconciliationJob>(
      QUEUE_NAMES.PAYMENT_RECONCILIATION,
      async (job: Job<PaymentReconciliationJob>) => {
        if (job.data.kind === 'reconcile_payment') {
          const result = await this.webhooks.reconcilePayment(
            job.data.orderId,
            job.data.checkoutId,
          );
          if (result.orderStatus === 'Paid') {
            await this.ensureProvisioningQueued(job.data.orderId);
          }
          return result;
        }
        return this.sweep();
      },
      {
        connection: createRedisConnection(),
        concurrency: 2,
      },
    );

    worker.on(
      'failed',
      async (
        job: Job<PaymentReconciliationJob> | undefined,
        error: Error,
      ) => {
        if (job && job.attemptsMade >= (job.opts.attempts ?? 5)) {
          this.logger.error(
            `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
          );
          await this.deadLetterProcessor.moveToDeadLetter(
            QUEUE_NAMES.PAYMENT_RECONCILIATION,
            job,
            error,
          );
        }
      },
    );

    return worker;
  }

  private async sweep(): Promise<{ checked: number; changed: number; errors: number }> {
    const pending = await this.prisma.orm.Payment.where({
      status: 'Pending',
    }).all();
    let checked = 0;
    let changed = 0;
    let errors = 0;

    for (const payment of pending) {
      if (!payment.providerRef || payment.orderId == null) continue;
      const order = await this.prisma.orm.Order.where({
        id: payment.orderId,
      }).first();
      if (!order) continue;
      checked += 1;
      try {
        const result = await this.webhooks.reconcilePayment(
          order.orderId,
          payment.providerRef,
        );
        if (result.changed) changed += 1;
        if (result.orderStatus === 'Paid') {
          await this.ensureProvisioningQueued(order.orderId);
        }
      } catch (error) {
        errors += 1;
        this.logger.warn(
          `Payment reconciliation failed for order ${order.orderId}: ${errorMessageForLog(error)}`,
        );
      }
    }

    return { checked, changed, errors };
  }

  private async ensureProvisioningQueued(orderId: string): Promise<void> {
    const order = await this.prisma.orm.Order.where({ orderId }).first();
    if (!order || order.status !== 'Paid') return;

    const externalId = `provision:${order.orderId}`;
    const existing = await this.prisma.orm.ProvisioningJob.where({
      externalId,
    }).first();
    if (
      existing &&
      ['Queued', 'Processing', 'Completed'].includes(existing.status)
    ) {
      return;
    }

    const prepared = await this.prisma.db.transaction((rawTx) =>
      this.enqueuer.prepareInTransaction({ orm: pickOrm(rawTx.orm) }, provisioningInputFromOrder(order)),
    );
    await this.enqueuer.enqueuePrepared(prepared);
  }
}
