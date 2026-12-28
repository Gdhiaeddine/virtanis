import { Injectable } from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';

import { PrismaService } from '../prisma/prisma.service.js';
import { pickOrm, type TransactionContext } from '../prisma/orm.js';
import { QueueProducerService } from '../queue/queue.producers.js';

export interface ProvisioningEnqueueInput {
  orderId: string;
  customerName: string;
  serviceName: string;
  providerName?: string;
  operation?: string;
  email: string;
  planId: string;
  planName: string;
  category: 'web' | 'vps';
  domainName: string;
  paymentMethod: string;
  amountDzd: number;
  idempotencyKey?: string;
}

export interface PreparedProvisioning {
  provisioningJobId: number;
  orderId: string;
  category: 'hosting' | 'vps';
  dispatchCount: number;
}

export function provisioningExternalId(orderId: string): string {
  return `provision:${orderId}`;
}

/**
 * Builds the shared outbox input from a persisted `Order` row. `Order` is the
 * source of truth; the payment metadata fallback only fills fields that legacy
 * orders may not have stored yet.
 */
export function provisioningInputFromOrder(
  order: any,
  fallback: Partial<ProvisioningEnqueueInput> = {},
): ProvisioningEnqueueInput {
  const category = order.category === 'vps' ? 'vps' : 'web';
  const domainName = String(
    order.domainName ?? fallback.domainName ?? 'app.virtanis.dz',
  ).trim() || 'app.virtanis.dz';
  const planId = String(order.planId ?? fallback.planId ?? '');
  return {
    orderId: String(order.orderId ?? fallback.orderId ?? ''),
    customerName: String(
      order.fullName ?? fallback.customerName ?? 'Virtanis Client',
    ),
    serviceName: domainName,
    providerName: fallback.providerName,
    operation:
      fallback.operation ??
      (category === 'vps' ? 'provision_vps' : 'create_account'),
    email: String(order.email ?? fallback.email ?? ''),
    planId,
    planName: String(
      order.planName ?? fallback.planName ?? (planId.includes('vps') ? 'VPS' : 'Hosting Plan'),
    ),
    category,
    domainName,
    paymentMethod: String(
      order.paymentMethod ?? fallback.paymentMethod ?? 'Chargily',
    ),
    amountDzd: Number(order.totalAmountDzd ?? fallback.amountDzd ?? 0),
    idempotencyKey: fallback.idempotencyKey,
  };
}

/**
 * Transactional outbox for provisioning.
 *
 * The `ProvisioningJob` row is the source of truth; BullMQ is only the wake-up
 * signal. Payment confirmation writes the row in the same database transaction
 * as the order/payment/ledger changes, then calls `enqueuePrepared` after the
 * commit. If the enqueue fails the row remains `Queued`, so the API returns an
 * error (webhook retried) and the worker sweeper can re-dispatch it later.
 */
@Injectable()
export class ProvisioningEnqueuer {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queueProducer: QueueProducerService,
  ) {}

  async prepareInTransaction(
    tx: TransactionContext,
    input: ProvisioningEnqueueInput,
  ): Promise<PreparedProvisioning> {
    const externalId = provisioningExternalId(input.orderId);
    const now = Temporal.Now.instant();
    const fields = {
      customerName: input.customerName,
      orderId: input.orderId,
      serviceName: input.serviceName,
      providerName: input.providerName ?? 'Pending selection',
      operation:
        input.operation ??
        (input.category === 'vps' ? 'provision_vps' : 'create_account'),
      email: input.email,
      category: input.category,
      planId: input.planId,
      planName: input.planName,
      domainName: input.domainName,
      paymentMethod: input.paymentMethod,
      amountDzd: String(input.amountDzd),
      idempotencyKey: input.idempotencyKey ?? null,
      updatedAt: new Date(),
    };

    // Caller-supplied idempotency key: if a job was already created with this
    // key, return the existing prepared result instead of re-arming.
    if (input.idempotencyKey) {
      const existingByKey = await tx.orm.ProvisioningJob.where({
        idempotencyKey: input.idempotencyKey,
      }).first();
      if (existingByKey) {
        return {
          provisioningJobId: existingByKey.id,
          orderId: input.orderId,
          category: input.category === 'vps' ? 'vps' : 'hosting',
          dispatchCount: Number(existingByKey.dispatchCount ?? 0),
        };
      }
    }

    const existing = await tx.orm.ProvisioningJob.where({ externalId }).first();
    if (existing) {
      const dispatchCount = Number(existing.dispatchCount ?? 0) + 1;
      await tx.orm.ProvisioningJob.where({ id: existing.id }).update({
        ...fields,
        status: 'Queued',
        dispatchCount,
        currentStep:
          existing.status === 'Completed' ? 'pending' : existing.currentStep || 'pending',
        errorMessage: null,
        providerResponse: null,
        completedAt: null,
        lastDispatchAt: now,
      });
      return {
        provisioningJobId: existing.id,
        orderId: input.orderId,
        category: input.category === 'vps' ? 'vps' : 'hosting',
        dispatchCount,
      };
    }

    const created = await tx.orm.ProvisioningJob.create({
      externalId,
      ...fields,
      status: 'Queued',
      attempts: 0,
      dispatchCount: 1,
      currentStep: 'pending',
      lastDispatchAt: now,
      createdAt: now,
    });

    return {
      provisioningJobId: created.id,
      orderId: input.orderId,
      category: input.category === 'vps' ? 'vps' : 'hosting',
      dispatchCount: 1,
    };
  }

  /**
   * Enqueues a previously committed outbox row. Enqueue errors propagate to
   * the caller so a webhook delivery can fail and be retried; the sweeper will
   * also pick up any row left `Queued`.
   */
  async enqueuePrepared(
    prepared: PreparedProvisioning,
  ): Promise<PreparedProvisioning> {
    await this.queueProducer.enqueueProvisioning({
      provisioningJobId: prepared.provisioningJobId,
      orderId: prepared.orderId,
      category: prepared.category,
      dispatchCount: prepared.dispatchCount,
    });
    return prepared;
  }

  /** Convenience: prepare in its own transaction then enqueue. */
  async enqueue(input: ProvisioningEnqueueInput): Promise<PreparedProvisioning> {
    const prepared = await this.prisma.db.transaction((rawTx) =>
      this.prepareInTransaction({ orm: pickOrm(rawTx.orm) }, input),
    );
    return this.enqueuePrepared(prepared);
  }
}
