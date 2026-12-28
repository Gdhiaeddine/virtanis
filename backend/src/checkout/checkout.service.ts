import crypto from 'node:crypto';
import { Temporal } from 'temporal-polyfill';
import {
  BadRequestException,
  BadGatewayException,
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { SessionPayload } from '../auth/session.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { FULL_DOMAIN_REGEX, checkSingleDomain } from '../lib/domain-check.js';
import { VPS_PLANS, getDomainPriceDzd } from '../lib/hosting-plans.js';
import type {
  CheckoutPayload,
  DomainOption,
  PaymentMethod,
} from './checkout.dto.js';
import { CheckoutRepository } from './checkout.repository.js';
import { formatErrorForLog } from '../common/log-sanitizer.js';
import { readJsonFile, writeJsonFile, DATA_DIR } from '../common/json-file.js';
import { sendEmailSafe } from '../lib/mailer.js';
import { PrismaService } from '../prisma/prisma.service.js';
import path from 'node:path';

const RECIPIENT_EMAIL =
  process.env.SUPPORT_NOTIFICATION_EMAIL?.trim() ||
  process.env.ADMIN_NOTIFICATION_EMAIL?.trim() ||
  '';

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function findVpsPlan(planId: string) {
  const vps = VPS_PLANS.find((v) => v.id === planId);
  if (!vps) return null;
  return {
    id: vps.id,
    name: vps.name,
    category: 'KVM VPS' as const,
    priceDzd: vps.priceDzd,
    period: 'month' as const,
  };
}

function generateOrderId() {
  const datePart = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const randPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `VRT-${datePart}-${randPart}`;
}

const IDEMPOTENCY_FILE = path.join(DATA_DIR, 'checkout-idempotency.json');
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

interface IdempotencyRecord {
  key: string;
  orderId: string;
  createdAt: string;
  response: unknown;
}

async function readIdempotencyStore(): Promise<Record<string, IdempotencyRecord>> {
  return readJsonFile(IDEMPOTENCY_FILE, () => ({}));
}

async function writeIdempotencyStore(store: Record<string, IdempotencyRecord>): Promise<void> {
  await writeJsonFile(IDEMPOTENCY_FILE, store);
}

async function checkIdempotency(key: string): Promise<{ orderId: string; response: unknown } | null> {
  const store = await readIdempotencyStore();
  const record = store[key];
  if (!record) return null;
  // Check TTL
  if (Date.now() - new Date(record.createdAt).getTime() > IDEMPOTENCY_TTL_MS) {
    delete store[key];
    await writeIdempotencyStore(store);
    return null;
  }
  return { orderId: record.orderId, response: record.response };
}

async function saveIdempotency(key: string, orderId: string, response: unknown): Promise<void> {
  const store = await readIdempotencyStore();
  store[key] = { key, orderId, createdAt: new Date().toISOString(), response };
  await writeIdempotencyStore(store);
}

@Injectable()
export class CheckoutService {
  constructor(
    private readonly checkoutRepository: CheckoutRepository,
    private readonly catalog: CatalogService,
    private readonly prisma: PrismaService,
  ) {}

  private async findPlan(planId: string) {
    const web = await this.catalog.findPlan(planId);
    if (web) {
      return {
        id: web.id,
        name: web.name,
        category: 'Web Hosting' as const,
        priceDzd: web.priceDzd,
        period: web.billingPeriod,
      };
    }
    return findVpsPlan(planId);
  }

  async submit(
    body: CheckoutPayload,
    session: SessionPayload | null,
    origin: string,
    idempotencyKey?: string,
  ) {
    const plan = await this.findPlan(body.planId);
    if (!plan) {
      throw new BadRequestException('Selected plan not found.');
    }

    const fullName = body.fullName?.trim() ?? '';
    const email = body.email?.trim() ?? '';
    const phone = body.phone?.trim() ?? '';
    const company = body.company?.trim() ?? '';
    const domainName = body.domainName?.trim() ?? '';
    const receiptRef = body.receiptRef?.trim() ?? '';
    const notes = body.notes?.trim() ?? '';
    const paymentMethod: PaymentMethod = body.paymentMethod ?? 'chargily';
    const domainOption: DomainOption = body.domainOption ?? 'new';
    const locale = body.locale === 'fr' ? 'fr' : 'en';
    const billingPeriod: 'year' | 'month' = body.billingPeriod ?? plan.period;

    if (!fullName || !email || !phone) {
      throw new BadRequestException(
        'Please fill in your name, email, and phone number.',
      );
    }

    if (paymentMethod === 'baridimob' && !receiptRef) {
      throw new BadRequestException(
        'Please enter your BaridiMob / CCP transfer reference.',
      );
    }

    // Idempotency check - return existing response if key already processed
    if (idempotencyKey) {
      const existing = await checkIdempotency(idempotencyKey);
      if (existing) {
        return existing.response;
      }
    }

    let domainPriceDzd = 0;
    if (domainOption === 'new') {
      const normalizedDomain = domainName.toLowerCase();
      if (!normalizedDomain || !FULL_DOMAIN_REGEX.test(normalizedDomain)) {
        throw new BadRequestException(
          'Please enter a valid domain name to register.',
        );
      }

      const domainCheck = await checkSingleDomain(normalizedDomain);
      if (domainCheck.status === 'taken') {
        throw new ConflictException(
          `${normalizedDomain} is already registered and cannot be ordered. Choose an available domain or switch to 'Use my existing domain'.`,
        );
      }
      if (domainCheck.status !== 'available') {
        throw new UnprocessableEntityException(
          `Unable to verify availability for ${normalizedDomain}. Please try again or choose another domain.`,
        );
      }

      domainPriceDzd = getDomainPriceDzd(normalizedDomain);
    }

    // Validate and apply coupon code if provided
    let couponDiscountDzd = 0;
    let couponCode: string | null = null;
    if (body.couponCode) {
      const coupon = await this.prisma.orm.CouponPromotion.where({
        code: body.couponCode.trim().toUpperCase(),
      }).first();
      if (!coupon || !coupon.active) {
        throw new BadRequestException('Invalid or inactive coupon code.');
      }
      const now = Temporal.Now.instant();
      if (coupon.validUntil && Temporal.Instant.compare(coupon.validUntil, now) < 0) {
        throw new BadRequestException('Coupon code has expired.');
      }
      if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
        throw new BadRequestException('Coupon code usage limit reached.');
      }
      const subtotalBeforeCoupon = plan.priceDzd + domainPriceDzd;
      if (coupon.minOrderDzd && subtotalBeforeCoupon < Number(coupon.minOrderDzd)) {
        throw new BadRequestException(
          `Order total must be at least ${coupon.minOrderDzd} DA to use this coupon.`,
        );
      }
      couponCode = coupon.code;
      if (coupon.discountType === 'Percentage') {
        couponDiscountDzd = Math.round(
          (subtotalBeforeCoupon * Number(coupon.discountValue)) / 100,
        );
      } else {
        couponDiscountDzd = Math.min(
          Number(coupon.discountValue),
          subtotalBeforeCoupon,
        );
      }
    }

    const totalAmountDzd = plan.priceDzd + domainPriceDzd - couponDiscountDzd;
    const orderId = generateOrderId();
    const checkoutBase =
      locale === 'fr' ? `${origin}/fr/checkout` : `${origin}/checkout`;

    // Chargily Pay v2 integration when CHARGILY_API_KEY is configured
    const chargilyKey = process.env.CHARGILY_API_KEY;
    if (paymentMethod === 'chargily' && chargilyKey) {
      const isLive = process.env.CHARGILY_MODE === 'live';
      const endpoint = isLive
        ? 'https://pay.chargily.net/api/v2/checkouts'
        : 'https://pay.chargily.net/test/api/v2/checkouts';

      try {
        const chargilyRes = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${chargilyKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: totalAmountDzd,
            currency: 'dzd',
            success_url: `${checkoutBase}?status=success&order=${encodeURIComponent(orderId)}&plan=${encodeURIComponent(plan.id)}`,
            failure_url: `${checkoutBase}?status=failed&order=${encodeURIComponent(orderId)}&plan=${encodeURIComponent(plan.id)}`,
            webhook_endpoint: `${origin}/api/webhooks/chargily`,
            locale,
            description: `${plan.name} (${plan.category})${domainPriceDzd > 0 ? ` + ${domainName}` : ''} â€” ${orderId}`,
            metadata: {
              orderId,
              planId: plan.id,
              planName: plan.name,
              domainPriceDzd: String(domainPriceDzd),
              totalAmountDzd: String(totalAmountDzd),
              customerName: fullName,
              customerEmail: email,
              customerPhone: phone,
              domainOption,
              domainName,
              ...(couponCode ? { couponCode, couponDiscountDzd: String(couponDiscountDzd) } : {}),
            },
          }),
        });

        if (chargilyRes.ok) {
          const data = (await chargilyRes.json()) as { checkout_url?: string };
          if (data.checkout_url) {
            // Record the order and the subscription it pays for.
            await this.checkoutRepository.recordOrderAndSubscription({
              orderId,
              userId: session?.userId,
              email,
              fullName,
              phone,
              planId: plan.id,
              planName: plan.name,
              category: plan.category === 'KVM VPS' ? 'vps' : 'web',
              domainOption,
              domainName,
              domainPriceDzd,
              totalAmountDzd,
              paymentMethod,
              receiptRef,
              priceDzd: plan.priceDzd,
              billingPeriod,
              status: 'pending_verification',
            });

            // Increment coupon usage if a coupon was applied
            if (couponCode) {
              const couponRow = await this.prisma.orm.CouponPromotion.where({
                code: couponCode,
              }).first();
              if (couponRow) {
                await this.prisma.orm.CouponPromotion.where({
                  id: couponRow.id,
                }).update({
                  usedCount: Number(couponRow.usedCount) + 1,
                });
              }
            }

            const chargilyResponse = {
              ok: true,
              mode: 'chargily',
              orderId,
              checkoutUrl: data.checkout_url,
              couponCode,
              couponDiscountDzd,
              amountDzd: totalAmountDzd,
              invoiceNumber: `INV-${orderId}`,
            };
            if (idempotencyKey) {
              await saveIdempotency(idempotencyKey, orderId, chargilyResponse);
            }
            return chargilyResponse;
          }
        }
      } catch (err) {
        console.error('Chargily Pay checkout creation failed:', formatErrorForLog(err));
        throw new BadGatewayException(
          'Unable to initialize Chargily Pay checkout. Please try BaridiMob/CCP or try again.',
        );
      }
    }

// Send order notification via Brevo when configured
    try {
      if (RECIPIENT_EMAIL) {
        await sendEmailSafe({
          to: RECIPIENT_EMAIL,
        replyTo: email,
        subject: `[Virtanis Order ${orderId}] ${plan.name} (${totalAmountDzd.toLocaleString('en-US')} DA)`,
        html: `
          <div style="background:#050505;color:#ffffff;padding:28px;font-family:Arial,sans-serif;border-radius:12px;">
            <p style="color:#ef4444;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 8px;">New Hosting Order</p>
            <h1 style="margin:0 0 18px;font-size:24px;">Order ${escapeHtml(orderId)}</h1>
            <p><strong>Plan:</strong> ${escapeHtml(plan.name)} (${escapeHtml(plan.category)}) — ${plan.priceDzd.toLocaleString('en-US')} DA / ${plan.period}</p>
            ${domainPriceDzd > 0 ? `<p><strong>Domain Registration:</strong> ${escapeHtml(domainName)} — ${domainPriceDzd.toLocaleString('en-US')} DA / year</p>` : ''}
            <p><strong>Total Due:</strong> ${totalAmountDzd.toLocaleString('en-US')} DA</p>
            <p><strong>Payment Method:</strong> ${escapeHtml(paymentMethod)}</p>
            ${receiptRef ? `<p><strong>Transfer Reference:</strong> ${escapeHtml(receiptRef)}</p>` : ''}
            <hr style="border:none;border-top:1px solid #262626;margin:18px 0;" />
            <p><strong>Customer:</strong> ${escapeHtml(fullName)}</p>
            <p><strong>Email:</strong> ${escapeHtml(email)}</p>
            <p><strong>Phone:</strong> ${escapeHtml(phone)}</p>
            ${company ? `<p><strong>Company:</strong> ${escapeHtml(company)}</p>` : ''}
            <p><strong>Domain Option:</strong> ${escapeHtml(domainOption)} ${domainName ? `(${escapeHtml(domainName)})` : ''}</p>
            ${notes ? `<p><strong>Notes:</strong> ${escapeHtml(notes)}</p>` : ''}
          </div>
        `,
        });
      }
    } catch (err) {
      console.error('Failed to send order email:', formatErrorForLog(err));
    }

    // Record the order and the subscription it pays for
    await this.checkoutRepository.recordOrderAndSubscription({
      orderId,
      userId: session?.userId,
      email,
      fullName,
      phone,
      planId: plan.id,
      planName: plan.name,
      category: plan.category === 'KVM VPS' ? 'vps' : 'web',
      domainOption,
      domainName,
      domainPriceDzd,
      totalAmountDzd,
      paymentMethod,
      receiptRef,
      priceDzd: plan.priceDzd,
      billingPeriod,
      status: 'pending_verification',
    });

    // Increment coupon usage if a coupon was applied
    if (couponCode) {
      const couponRow = await this.prisma.orm.CouponPromotion.where({
        code: couponCode,
      }).first();
      if (couponRow) {
        await this.prisma.orm.CouponPromotion.where({
          id: couponRow.id,
        }).update({
          usedCount: Number(couponRow.usedCount) + 1,
        });
      }
    }

    const manualResponse = {
      ok: true,
      mode: 'manual',
      orderId,
      planName: plan.name,
      amountDzd: totalAmountDzd,
      domainPriceDzd,
      period: billingPeriod,
      status: 'pending_verification',
      couponCode,
      couponDiscountDzd,
      invoiceNumber: `INV-${orderId}`,
    };
    if (idempotencyKey) {
      await saveIdempotency(idempotencyKey, orderId, manualResponse);
    }
    return manualResponse;
  }

  /**
   * Public lookup of an order's payment status by orderId.
   * Used by the frontend after returning from the Chargily redirect to verify
   * that the webhook has confirmed the payment. The frontend redirect alone
   * is never treated as proof of payment.
   */
  async getOrderStatus(orderId: string): Promise<{
    orderId: string;
    status: string;
    paymentStatus: string;
    amountDzd: number;
    paid: boolean;
  } | null> {
    const order = await this.prisma.orm.Order.where({
      orderId,
    }).first();
    if (!order) return null;

    return {
      orderId: order.orderId,
      status: order.status,
      paymentStatus: order.status === 'Paid' ? 'Paid' : 'Pending',
      amountDzd: Number(order.totalAmountDzd),
      paid: order.status === 'Paid',
    };
  }
}
