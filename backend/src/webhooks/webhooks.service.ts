import crypto from 'node:crypto';
import { HttpException, Injectable } from '@nestjs/common';
import { Resend } from 'resend';
import { ProvisionServiceProcessor } from '../queue/processors/provision-service.processor.js';
import type { ChargilyWebhookEvent } from './webhooks.dto.js';
import type { ProvisionServiceJob } from '../queue/queue.types.js';
import { readJsonFile, writeJsonFile, DATA_DIR } from '../common/json-file.js';
import path from 'node:path';

const RECIPIENT_EMAIL = 'guettafdhiaeddine@gmail.com';
const FROM_EMAIL = 'onboarding@resend.dev';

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
    private readonly provisionProcessor: ProvisionServiceProcessor,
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

      const provisionJob: ProvisionServiceJob = {
        orderId,
        email: customerEmail || 'demo@virtanis.com',
        fullName: customerName,
        planId,
        planName,
        category: planId.includes('vps') ? 'vps' : 'web',
        domainName,
        totalAmountDzd,
        paymentMethod: 'chargily',
      };

      try {
        await this.provisionProcessor.scheduleProvision(provisionJob);
      } catch (err) {
        console.error(
          'Failed to enqueue provisioning job on Chargily webhook:',
          err,
        );
      }

      // Mark as processed after successful provisioning enqueue
      if (checkoutId) {
        await saveWebhookIdempotency(checkoutId);
      }

      if (process.env.RESEND_API_KEY) {
        try {
          const resend = new Resend(process.env.RESEND_API_KEY);
          await resend.emails.send({
            from: FROM_EMAIL,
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
          console.error('Failed to send paid webhook notification:', err);
        }
      }
    }

    return { received: true };
  }
}
