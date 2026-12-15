import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';
import { PrismaService } from '../prisma/prisma.service.js';
import type { RecordOrderInput } from './checkout.dto.js';

/** Checkout's payment methods map onto the ledger enum. */
const PAYMENT_METHOD = {
  chargily: 'Chargily',
  baridimob: 'BaridiMob',
  international: 'Bank_Transfer',
} as const;

const ORDER_STATUS = {
  paid: 'Paid',
  pending_verification: 'Payment_Review',
} as const;

type LedgerPaymentMethod =
  (typeof PAYMENT_METHOD)[keyof typeof PAYMENT_METHOD];

type LedgerOrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

export function ledgerPaymentMethod(method: string): LedgerPaymentMethod {
  return PAYMENT_METHOD[method as keyof typeof PAYMENT_METHOD] ?? 'Bank_Transfer';
}

export function ledgerOrderStatus(status: string): LedgerOrderStatus {
  return ORDER_STATUS[status as keyof typeof ORDER_STATUS] ?? 'Payment_Review';
}

/** Calendar renewal dates: an instant cannot add years or months. */
export function renewalInstant(period: string): Temporal.Instant {
  const renew = new Date();
  if (period === 'year') {
    renew.setUTCFullYear(renew.getUTCFullYear() + 1);
  } else {
    renew.setUTCMonth(renew.getUTCMonth() + 1);
  }
  return Temporal.Instant.from(renew.toISOString());
}

@Injectable()
export class CheckoutRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Records the order and the subscription it pays for as one unit. Safe to
   * call twice with the same `orderId` (a retried webhook or a double-submit):
   * the second call updates the existing rows instead of duplicating them.
   */
  async recordOrderAndSubscription(input: RecordOrderInput): Promise<void> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const status = ledgerOrderStatus(input.status);
    const paymentMethod = ledgerPaymentMethod(input.paymentMethod);
    const now = Temporal.Now.instant();

    await this.prisma.transaction(async (tx) => {
      const user = input.userId
        ? await tx.orm.User.where({ uuid: input.userId }).first()
        : await tx.orm.User.where({ email: normalizedEmail }).first();

      const order = await tx.orm.Order.where({ orderId: input.orderId }).first();
      if (order) {
        await tx.orm.Order.where({ id: order.id }).update({
          userId: user?.id ?? order.userId,
          email: normalizedEmail,
          fullName: input.fullName,
          phone: input.phone,
          planId: input.planId,
          planName: input.planName,
          category: input.category,
          domainOption: input.domainOption,
          domainName: input.domainName || null,
          domainPriceDzd: String(input.domainPriceDzd),
          totalAmountDzd: String(input.totalAmountDzd),
          paymentMethod,
          receiptRef: input.receiptRef || null,
          status,
          updatedAt: new Date(),
        });
      } else {
        await tx.orm.Order.create({
          uuid: `ord_${crypto.randomBytes(8).toString('hex')}`,
          orderId: input.orderId,
          userId: user?.id ?? null,
          email: normalizedEmail,
          fullName: input.fullName,
          phone: input.phone,
          planId: input.planId,
          planName: input.planName,
          category: input.category,
          domainOption: input.domainOption,
          domainName: input.domainName || null,
          domainPriceDzd: String(input.domainPriceDzd),
          totalAmountDzd: String(input.totalAmountDzd),
          paymentMethod,
          receiptRef: input.receiptRef || null,
          status,
          createdAt: now,
          updatedAt: new Date(),
        });
      }

      const subscription = await tx.orm.Subscription.where({
        orderId: input.orderId,
      }).first();
      const subscriptionFields = {
        userId: user?.id ?? null,
        planId: input.planId,
        planName: input.planName,
        category: input.category,
        domain: input.domainName || 'app.virtanis.dz',
        status: (input.status === 'paid' ? 'Active' : 'Pending') as
          | 'Active'
          | 'Pending',
        priceDzd: String(input.priceDzd),
        billingPeriod: input.billingPeriod,
        renewsAt: renewalInstant(input.billingPeriod),
        updatedAt: new Date(),
      };

      if (subscription) {
        await tx.orm.Subscription.where({ id: subscription.id }).update(
          subscriptionFields,
        );
      } else {
        await tx.orm.Subscription.create({
          uuid: `sub_${crypto.randomBytes(8).toString('hex')}`,
          orderId: input.orderId,
          nameservers: [],
          createdAt: now,
          ...subscriptionFields,
        });
      }
    });
  }
}
