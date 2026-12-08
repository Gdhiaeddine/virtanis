import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { readCustomerDb, writeCustomerDb } from '../common/customer-db.js';
import type { RecordOrderInput } from './checkout.dto.js';

/**
 * Data access for the `orders` and `subscriptions` collections of
 * `.data/virtanis-db.json` (the checkout domain's slice of the file).
 */
@Injectable()
export class CheckoutRepository {
  async recordOrderAndSubscription(input: RecordOrderInput): Promise<void> {
    const db = await readCustomerDb();
    const normalizedEmail = input.email.trim().toLowerCase();
    const matchedUser =
      (input.userId
        ? db.users.find((u) => u.id === input.userId)
        : undefined) ?? db.users.find((u) => u.email.toLowerCase() === normalizedEmail);

    const now = new Date();
    const renew = new Date(now);
    if (input.billingPeriod === 'year') {
      renew.setFullYear(renew.getFullYear() + 1);
    } else {
      renew.setMonth(renew.getMonth() + 1);
    }

    db.orders.unshift({
      orderId: input.orderId,
      userId: matchedUser?.id,
      email: normalizedEmail,
      fullName: input.fullName,
      phone: input.phone,
      planId: input.planId,
      planName: input.planName,
      category: input.category,
      domainOption: input.domainOption,
      domainName: input.domainName || 'pending-setup.virtanis.dz',
      domainPriceDzd: input.domainPriceDzd,
      totalAmountDzd: input.totalAmountDzd,
      paymentMethod: input.paymentMethod,
      receiptRef: input.receiptRef,
      status: input.status,
      createdAt: now.toISOString(),
    });

    db.subscriptions.unshift({
      id: `sub_${crypto.randomBytes(5).toString('hex')}`,
      userId: matchedUser?.id ?? '',
      email: normalizedEmail,
      planId: input.planId,
      planName: input.planName,
      category: input.category,
      domain: input.domainName || 'app.virtanis.dz',
      status: input.status === 'paid' ? 'active' : 'pending_verification',
      priceDzd: input.priceDzd,
      billingPeriod: input.billingPeriod,
      renewsAt: renew.toISOString().slice(0, 10),
      usage: {
        diskUsedGb: 0.1,
        mailboxesUsed: 0,
        databasesUsed: 0,
        subdomainsUsed: 0,
      },
      createdAt: now.toISOString(),
    });

    await writeCustomerDb(db);
  }
}
