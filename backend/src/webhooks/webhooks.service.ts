import crypto from 'node:crypto';
import { HttpException, Injectable } from '@nestjs/common';
import { Resend } from 'resend';
import { ProvisionService } from '../provision/provision.service.js';
import type { ChargilyWebhookEvent } from './webhooks.dto.js';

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

@Injectable()
export class WebhooksService {
  constructor(private readonly provision: ProvisionService) {}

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

      try {
        await this.provision.provisionPaidOrder({
          orderId,
          email: customerEmail || 'demo@virtanis.com',
          fullName: customerName,
          planId,
          planName,
          category: planId.includes('vps') ? 'vps' : 'web',
          domainName,
          totalAmountDzd,
          paymentMethod: 'chargily',
        });
      } catch (err) {
        console.error(
          'Automated provisioning failed on Chargily webhook:',
          err,
        );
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
              <h2>Order ${orderId} Paid &amp; Provisioned</h2>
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
