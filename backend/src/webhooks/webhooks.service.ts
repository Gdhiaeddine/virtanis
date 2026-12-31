import crypto from 'node:crypto';
import { Temporal } from 'temporal-polyfill';
import { HttpException, Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { pickOrm } from '../prisma/orm.js';
import { sendEmailSafe } from '../lib/mailer.js';
import {
  getChargilyCheckout,
  mapChargilyStatusToOrderStatus,
  type ChargilyCheckoutStatus,
} from '../lib/chargily-client.js';
import type { ChargilyWebhookEvent } from './webhooks.dto.js';
import {
  ProvisioningEnqueuer,
  provisioningExternalId,
  provisioningInputFromOrder,
  type PreparedProvisioning,
} from '../provision/provisioning-enqueuer.service.js';
import { ProvisionService } from '../provision/provision.service.js';
import { readJsonFile, writeJsonFile, DATA_DIR } from '../common/json-file.js';
import { formatErrorForLog } from '../common/log-sanitizer.js';
import path from 'node:path';

const RECIPIENT_EMAIL = 'guettafdhiaeddine@gmail.com';

function verifySignature(
  payload: string,
  signature: string | undefined,
  secret: string,
) {
  if (!signature) return false;
  const computed = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');

  const sigBuf = Buffer.from(signature, 'utf8');
  const compBuf = Buffer.from(computed, 'utf8');
  if (sigBuf.length !== compBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, compBuf);
}

const WEBHOOK_IDEMPOTENCY_FILE = path.join(DATA_DIR, 'webhook-idempotency.json');
const WEBHOOK_IDEMPOTENCY_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface WebhookIdempotencyRecord {
  eventId: string;
  processedAt: string;
}

async function readWebhookIdempotencyStore(): Promise<Record<string, WebhookIdempotencyRecord>> {
  return readJsonFile(WEBHOOK_IDEMPOTENCY_FILE, () => ({}));
}

async function writeWebhookIdempotencyStore(store: Record<string, WebhookIdempotencyRecord>): Promise<void> {
  await writeJsonFile(WEBHOOK_IDEMPOTENCY_FILE, store);
}

async function checkWebhookIdempotency(eventId: string): Promise<boolean> {
  const store = await readWebhookIdempotencyStore();
  const record = store[eventId];
  if (!record) return false;
  // Check TTL
  if (Date.now() - new Date(record.processedAt).getTime() > WEBHOOK_IDEMPOTENCY_TTL_MS) {
    delete store[eventId];
    await writeWebhookIdempotencyStore(store);
    return false;
  }
  return true;
}

async function saveWebhookIdempotency(eventId: string): Promise<void> {
  const store = await readWebhookIdempotencyStore();
  store[eventId] = { eventId, processedAt: new Date().toISOString() };
  await writeWebhookIdempotencyStore(store);
}

@Injectable()
export class WebhooksService {
  constructor(
    private readonly provisioningEnqueuer: ProvisioningEnqueuer,
    private readonly prisma: PrismaService,
    @Optional() private readonly provisionService?: ProvisionService,
  ) {}

  async handleChargily(rawBody: Buffer | undefined, signature?: string) {
    const apiKey = process.env.CHARGILY_API_KEY;
    if (!apiKey) {
      throw new HttpException(
        'Chargily webhook secret is not configured.',
        500,
      );
    }

    if (!rawBody) {
      throw new HttpException('Invalid webhook signature.', 403);
    }

    const payload = rawBody.toString('utf8');
    if (!verifySignature(payload, signature, apiKey)) {
      throw new HttpException('Invalid webhook signature.', 403);
    }

    let event: ChargilyWebhookEvent;
    try {
      event = JSON.parse(payload) as ChargilyWebhookEvent;
    } catch {
      throw new HttpException('Invalid JSON body.', 400);
    }

    if (event.type === 'checkout.paid') {
      // Use Chargily's checkout ID as idempotency key
      const checkoutId = event.data?.id;
      if (checkoutId && await checkWebhookIdempotency(checkoutId)) {
        // Already processed this checkout - return success without reprocessing
        return { received: true, duplicate: true };
      }

      const meta = event.data?.metadata ?? {};
      const orderId = meta.orderId ?? event.data?.id ?? 'N/A';
      const planId = meta.planId ?? 'v-business';
      const planName = meta.planName ?? 'Hosting Plan';
      const customerEmail = meta.customerEmail ?? '';
      const customerName = meta.customerName ?? 'Virtanis Client';
      const domainName = meta.domainName ?? 'app.virtanis.dz';
      const totalAmountDzd = Number(
        meta.totalAmountDzd ?? event.data?.amount ?? 0,
      );

      // Commit the payment confirmation and its provisioning outbox row in
      // one transaction: the audit row, the order status, the payment ledger
      // and the ProvisioningJob move together, so a crash can never leave an
      // order marked Paid without its provisioning work persisted.
      let prepared: PreparedProvisioning | null = null;
      try {
        prepared = await this.recordPaymentConfirmation({
          orderId,
          checkoutId,
          amountDzd: totalAmountDzd,
          eventType: event.type,
          rawPayload: payload,
          fallback: {
            orderId,
            customerName,
            email: customerEmail || '',
            planId,
            planName,
            category: planId.includes('vps') ? 'vps' : 'web',
            domainName,
            paymentMethod: 'Chargily',
            amountDzd: totalAmountDzd,
          },
        });
      } catch (err) {
        // Nothing was committed, so a 5xx lets Chargily retry cleanly.
        console.error('Failed to record Chargily payment confirmation:', formatErrorForLog(err));
        throw new HttpException('Unable to record payment confirmation.', 500);
      }

      // Enqueue only after the commit - the worker must never pick up an
      // order that is still Pending_Payment. The ProvisioningJob row is
      // already persisted as Queued; if dispatch fails, we propagate the
      // failure (without saving idempotency) so the gateway retry or the
      // worker sweeper recovers the row.
      if (prepared) {
        try {
          await this.provisioningEnqueuer.enqueuePrepared(prepared);
        } catch (err) {
          console.error(
            'Failed to enqueue provisioning job on Chargily webhook:',
            formatErrorForLog(err),
          );
          throw new HttpException('Unable to enqueue provisioning job.', 500);
        }
        if (this.provisionService) {
          try {
            await this.provisionService.processProvisioningJob({
              provisioningJobId: prepared.provisioningJobId,
              orderId: prepared.orderId,
              dispatchCount: prepared.dispatchCount,
            });
          } catch (err) {
            console.error(
              'Immediate inline provisioning failed (worker will retry):',
              formatErrorForLog(err),
            );
          }
        }
      }

      // Mark as processed after successful provisioning enqueue
      if (checkoutId) {
        await saveWebhookIdempotency(checkoutId);
      }

      try {
        await sendEmailSafe({
          to: RECIPIENT_EMAIL,
          subject: `[PAID] Virtanis Order ${orderId} — ${planName}`,
          html: `
            <div style="background:#050505;color:#ffffff;padding:24px;font-family:Arial,sans-serif;">
              <p style="color:#ef4444;font-weight:700;text-transform:uppercase;">Chargily Pay Confirmed</p>
              <h2>Order ${orderId} Paid &amp; Provisioning Queued</h2>
              <p>Plan: ${planName}</p>
              <p>Amount: ${event.data?.amount ?? ''} ${event.data?.currency ?? 'DZD'}</p>
              <p>Customer: ${customerName} (${customerEmail})</p>
            </div>
          `,
        });
      } catch (err) {
        console.error('Failed to send paid webhook notification:', formatErrorForLog(err));
      }
    } else if (
      event.type === 'checkout.expired' ||
      event.type === 'checkout.failed' ||
      event.type === 'checkout.canceled'
    ) {
      // Handle terminal non-payment states: mark the order as failed/expired
      // and record the event for audit. No provisioning is enqueued.
      const checkoutId = event.data?.id;
      const meta = event.data?.metadata ?? {};
      const orderId = meta.orderId ?? event.data?.id ?? 'N/A';
      const totalAmountDzd = Number(
        meta.totalAmountDzd ?? event.data?.amount ?? 0,
      );

      const targetStatus: 'Payment_Failed' | 'Expired' =
        event.type === 'checkout.expired' ? 'Expired' : 'Payment_Failed';

      try {
        await this.recordPaymentTerminalEvent({
          orderId,
          checkoutId,
          amountDzd: totalAmountDzd,
          eventType: event.type,
          targetStatus,
          rawPayload: payload,
        });
      } catch (err) {
        console.error(
          `Failed to record Chargily ${event.type} event:`,
          formatErrorForLog(err),
        );
        throw new HttpException(
          'Unable to record payment terminal event.',
          500,
        );
      }

      if (checkoutId) {
        await saveWebhookIdempotency(checkoutId);
      }
    }

    return { received: true };
  }

  /**
   * Commits a confirmed payment as one unit: the inbound-event audit row,
   * the order flipping to `Paid`, and the `Payment` + `Transaction` ledger
   * rows all land together or not at all.
   *
   * Each ledger write is guarded by its own natural key, so a delivery that
   * slips past the JSON idempotency store cannot double-record. The whole
   * block runs before the provisioning job is enqueued, so the worker never
   * picks up an order that is still `Pending_Payment`.
   */
  private async recordPaymentConfirmation(input: {
    orderId: string;
    checkoutId: string | undefined;
    amountDzd: number;
    eventType: string;
    /** The raw, already-signature-verified request body. */
    rawPayload: string;
    /** Metadata fields used only when legacy Order rows lack a column. */
    fallback?: Partial<import('../provision/provisioning-enqueuer.service.js').ProvisioningEnqueueInput>;
  }): Promise<PreparedProvisioning | null> {
    return this.prisma.db.transaction(
      async (rawTx) => {
        const tx = { orm: pickOrm(rawTx.orm) };
        const webhookEvent = await tx.orm.WebhookEvent.create({
          source: 'chargily',
          eventType: input.eventType,
          // Re-parsing the body we already verified yields a plain JSON
          // value; the event interface has no index signature and so is not
          // assignable to the column's JSON type.
          payload: JSON.parse(input.rawPayload),
          processed: false,
        });

        const order = await tx.orm.Order.where({
          orderId: input.orderId,
        }).first();

        let prepared: PreparedProvisioning | null = null;
        if (order) {
          // Never downgrade an already Active service back to Paid on a
          // replayed delivery.
          if (order.status !== 'Active') {
            await tx.orm.Order.where({ orderId: order.orderId }).update({
              status: 'Paid',
            });
          }

          // One row per provider checkout, falling back to the order when
          // the delivery carries no checkout id.
          const dedupeKey = input.checkoutId ?? order.orderId;
          const payment = input.checkoutId
            ? await tx.orm.Payment.where({
                providerRef: input.checkoutId,
              }).first()
            : await tx.orm.Payment.where({ reference: order.orderId }).first();
          if (!payment) {
            await tx.orm.Payment.create({
              uuid: crypto.randomUUID(),
              userId: order.userId,
              orderId: order.id,
              amountDzd: String(input.amountDzd),
              currency: 'DZD',
              method: 'Chargily',
              status: 'Succeeded',
              reference: order.orderId,
              providerRef: input.checkoutId ?? null,
              metadata: { eventType: input.eventType },
              paidAt: Temporal.Now.instant(),
            });
          }

          const ledgered = await tx.orm.Transaction.where({
            reference: dedupeKey,
          }).first();
          if (!ledgered) {
            await tx.orm.Transaction.create({
              uuid: crypto.randomUUID(),
              userId: order.userId,
              date: Temporal.Now.instant(),
              // This flow does not issue an Invoice row yet, so the ledger
              // entry borrows the order id as its document number.
              invoiceNumber: `INV-${order.orderId}`,
              orderId: order.id,
              paymentMethod: 'Chargily',
              amountDzd: String(input.amountDzd),
              status: 'Succeeded',
              reference: dedupeKey,
            });
          }

          const externalId = provisioningExternalId(order.orderId);
          const existingJob = await tx.orm.ProvisioningJob.where({
            externalId,
          }).first();
          const liveJobStatuses = ['Queued', 'Processing', 'Completed', 'Retrying'];
          if (
            order.status !== 'Active' &&
            (!existingJob || !liveJobStatuses.includes(existingJob.status))
          ) {
            prepared = await this.provisioningEnqueuer.prepareInTransaction(
              tx,
              provisioningInputFromOrder(order, input.fallback),
            );
          }
        }

        await tx.orm.WebhookEvent.where({ id: webhookEvent.id }).update({
          processed: true,
          processedAt: Temporal.Now.instant(),
        });

        return prepared;
      },
      {
        isolationLevel: 'Serializable',
        timeout: 5000,
      },
    );
  }

  /**
   * Records a terminal non-payment event (expired/failed/canceled): marks
   * the order as Payment_Failed or Expired, records the Payment ledger row
   * as Failed, and audits the webhook event. No provisioning is enqueued.
   */
  private async recordPaymentTerminalEvent(input: {
    orderId: string;
    checkoutId: string | undefined;
    amountDzd: number;
    eventType: string;
    targetStatus: 'Payment_Failed' | 'Expired';
    /** The raw, already-signature-verified request body. */
    rawPayload: string;
  }): Promise<void> {
    await this.prisma.db.transaction(
      async (rawTx) => {
        const tx = { orm: pickOrm(rawTx.orm) };
        const webhookEvent = await tx.orm.WebhookEvent.create({
          source: 'chargily',
          eventType: input.eventType,
          payload: JSON.parse(input.rawPayload),
          processed: false,
        });

        const order = await tx.orm.Order.where({
          orderId: input.orderId,
        }).first();

        if (order) {
          await tx.orm.Order.where({ orderId: order.orderId }).update({
            status: input.targetStatus,
          });

          const dedupeKey = input.checkoutId ?? order.orderId;
          const payment = input.checkoutId
            ? await tx.orm.Payment.where({
                providerRef: input.checkoutId,
              }).first()
            : await tx.orm.Payment.where({ reference: order.orderId }).first();
          if (!payment) {
            await tx.orm.Payment.create({
              uuid: crypto.randomUUID(),
              userId: order.userId,
              orderId: order.id,
              amountDzd: String(input.amountDzd),
              currency: 'DZD',
              method: 'Chargily',
              status: 'Failed',
              reference: order.orderId,
              providerRef: input.checkoutId ?? null,
              metadata: { eventType: input.eventType },
              failedAt: Temporal.Now.instant(),
            });
          }

          const ledgered = await tx.orm.Transaction.where({
            reference: dedupeKey,
          }).first();
          if (!ledgered) {
            await tx.orm.Transaction.create({
              uuid: crypto.randomUUID(),
              userId: order.userId,
              date: Temporal.Now.instant(),
              invoiceNumber: `INV-${order.orderId}`,
              orderId: order.id,
              paymentMethod: 'Chargily',
              amountDzd: String(input.amountDzd),
              status: 'Failed',
              reference: dedupeKey,
            });
          }
        }

        await tx.orm.WebhookEvent.where({ id: webhookEvent.id }).update({
          processed: true,
          processedAt: Temporal.Now.instant(),
        });
      },
      {
        isolationLevel: 'Serializable',
        timeout: 5000,
      },
    );
  }

  /**
   * Reconciles an order's payment status against the Chargily gateway.
   * Queries Chargily for the checkout status and updates the order/payment
   * records to match the gateway's authoritative state. Returns the observed
   * gateway status and whether a change was made.
   */
  async reconcilePayment(
    orderId: string,
    checkoutId: string,
  ): Promise<{
    orderId: string;
    gatewayStatus: ChargilyCheckoutStatus;
    orderStatus: string;
    changed: boolean;
  }> {
    const apiKey = process.env.CHARGILY_API_KEY;
    if (!apiKey) {
      throw new HttpException(
        'Chargily API key is not configured.',
        500,
      );
    }

    const checkout = await getChargilyCheckout(apiKey, checkoutId);
    if (!checkout) {
      throw new HttpException(
        `Chargily checkout ${checkoutId} not found.`,
        404,
      );
    }

    const targetOrderStatus = mapChargilyStatusToOrderStatus(checkout.status);

    const result = await this.prisma.db.transaction(
      async (rawTx) => {
        const tx = { orm: pickOrm(rawTx.orm) };
        const order = await tx.orm.Order.where({
          orderId,
        }).first();
        if (!order) {
          throw new HttpException('Order not found.', 404);
        }

        const changed = order.status !== targetOrderStatus;

        if (changed) {
          await tx.orm.Order.where({ orderId: order.orderId }).update({
            status: targetOrderStatus,
          });
        }

        const payment = checkoutId
          ? await tx.orm.Payment.where({
              providerRef: checkoutId,
            }).first()
          : null;

        if (payment && changed) {
          const newStatus =
            checkout.status === 'paid'
              ? 'Succeeded'
              : checkout.status === 'failed' || checkout.status === 'expired'
                ? 'Failed'
                : 'Pending';
          await tx.orm.Payment.where({ id: payment.id }).update({
            status: newStatus,
            ...(newStatus === 'Succeeded'
              ? { paidAt: Temporal.Now.instant() }
              : {}),
            ...(newStatus === 'Failed'
              ? { failedAt: Temporal.Now.instant() }
              : {}),
          });
        }

        let prepared: PreparedProvisioning | null = null;
        if (targetOrderStatus === 'Paid' && order.status !== 'Active') {
          const existingJob = await tx.orm.ProvisioningJob.where({
            externalId: provisioningExternalId(order.orderId),
          }).first();
          if (
            !existingJob ||
            !['Queued', 'Processing', 'Completed', 'Retrying'].includes(
              existingJob.status,
            )
          ) {
            prepared = await this.provisioningEnqueuer.prepareInTransaction(
              tx,
              provisioningInputFromOrder(order),
            );
          }
        }

        // Record the reconciliation as a webhook event for audit
        await tx.orm.WebhookEvent.create({
          source: 'chargily',
          eventType: `checkout.reconciled`,
          payload: {
            checkoutId,
            gatewayStatus: checkout.status,
            orderStatus: targetOrderStatus,
            changed,
          },
          processed: true,
          processedAt: Temporal.Now.instant(),
        });

        return { changed, prepared };
      },
      {
        isolationLevel: 'Serializable',
        timeout: 5000,
      },
    );

    if (result.prepared) {
      try {
        await this.provisioningEnqueuer.enqueuePrepared(result.prepared);
      } catch (err) {
        console.error(
          'Failed to enqueue provisioning job after payment reconciliation:',
          formatErrorForLog(err),
        );
        throw new HttpException('Unable to enqueue provisioning job.', 500);
      }
      if (this.provisionService) {
        try {
          await this.provisionService.processProvisioningJob({
            provisioningJobId: result.prepared.provisioningJobId,
            orderId: result.prepared.orderId,
            dispatchCount: result.prepared.dispatchCount,
          });
        } catch (err) {
          console.error(
            'Immediate inline provisioning after reconciliation failed (worker will retry):',
            formatErrorForLog(err),
          );
        }
      }
    }

    return {
      orderId,
      gatewayStatus: checkout.status,
      orderStatus: targetOrderStatus,
      changed: result.changed,
    };
  }
}
