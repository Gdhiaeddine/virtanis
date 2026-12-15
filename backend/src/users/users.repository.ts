import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  OrderRecord,
  SubscriptionRecord,
} from '../checkout/checkout.dto.js';
import type { SupportTicketRecord } from '../tickets/tickets.dto.js';
import type { UserRecord } from './users.dto.js';

/** `DatetimeTemporal` columns arrive as `Temporal.Instant`; the API speaks ISO strings. */
export function iso(value: unknown): string {
  if (value === null || value === undefined) return '';
  return (value as { toString(): string }).toString();
}

function day(value: unknown): string {
  return iso(value).slice(0, 10);
}

export function subscriptionStatus(status: string): SubscriptionRecord['status'] {
  if (status === 'Active') return 'active';
  if (status === 'Suspended') return 'suspended';
  return 'pending_verification';
}

export function orderStatus(status: string): OrderRecord['status'] {
  return status === 'Paid' ? 'paid' : 'pending_verification';
}

function subdomainsUsed(websites: unknown): number {
  if (!Array.isArray(websites)) return 0;
  return websites.filter(
    (site) => (site as { kind?: string } | null)?.kind === 'Subdomain',
  ).length;
}

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    const normalized = email.trim().toLowerCase();
    const user = await this.prisma.orm.User.where({ email: normalized }).first();
    return user ? this.toRecord(user) : null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const user = await this.prisma.orm.User.where({ uuid: id }).first();
    return user ? this.toRecord(user) : null;
  }

  async create(input: {
    fullName: string;
    email: string;
    phone: string;
    passwordHash: string;
  }): Promise<UserRecord> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const now = Temporal.Now.instant();

    const user = await this.prisma.orm.User.create({
      uuid: `usr_${crypto.randomBytes(6).toString('hex')}`,
      email: normalizedEmail,
      fullName: input.fullName.trim(),
      phone: input.phone.trim(),
      passwordHash: input.passwordHash,
      createdAt: now,
    });

    // Link any prior orders made with this email, then the subscriptions that
    // those orders paid for. Subscriptions carry no email of their own: their
    // link to a customer is the order that created them.
    await this.prisma.transaction(async (tx) => {
      const orders = await tx.orm.Order.where({
        email: normalizedEmail,
        userId: null,
      }).all();

      for (const order of orders) {
        await tx.orm.Order.where({ id: order.id }).update({
          userId: user.id,
        });
      }

      const orderIds = new Set(orders.map((order) => order.orderId));
      const orphans = await tx.orm.Subscription.where({ userId: null }).all();
      for (const subscription of orphans) {
        if (subscription.orderId && orderIds.has(subscription.orderId)) {
          await tx.orm.Subscription.where({ id: subscription.id }).update({
            userId: user.id,
          });
        }
      }
    });

    return this.toRecord(user);
  }

  /** Every customer record belonging to one user (by user id or email). */
  async getUserPortalData(
    userId: string,
    email: string,
  ): Promise<{
    subscriptions: SubscriptionRecord[];
    orders: OrderRecord[];
    tickets: SupportTicketRecord[];
  }> {
    const normalizedEmail = email.trim().toLowerCase();
    // Session ids are user uuids, not the numeric primary key the other tables
    // reference. An unknown id falls back to -1, which matches no row.
    const owner = await this.prisma.orm.User.where({ uuid: userId }).first();
    const numericUserId = owner?.id ?? -1;

    const [ownedSubscriptions, orphanSubscriptions, byEmail, byUser] =
      await Promise.all([
        this.prisma.orm.Subscription.where({ userId: numericUserId }).all(),
        this.prisma.orm.Subscription.where({ userId: null }).all(),
        this.prisma.orm.Order.where({ email: normalizedEmail }).all(),
        this.prisma.orm.Order.where({ userId: numericUserId }).all(),
      ]);

    // An order is the customer's when it is theirs or was placed with their
    // email before they had an account.
    const orderIds = new Set<string>();
    const orders = [...byUser, ...byEmail].filter((order) => {
      if (orderIds.has(order.orderId)) return false;
      if (order.userId !== null && order.userId !== numericUserId) return false;
      orderIds.add(order.orderId);
      return true;
    });

    const subscriptions = [
      ...ownedSubscriptions,
      ...orphanSubscriptions.filter(
        (subscription) =>
          subscription.orderId !== null &&
          orderIds.has(subscription.orderId),
      ),
    ];

    const tickets = await this.prisma.orm.Ticket.where({
      userId: numericUserId,
    }).all();
    const replies = await this.prisma.orm.TicketReply.where({}).all();

    return {
      subscriptions: subscriptions.map((subscription) => ({
        id: subscription.uuid,
        userId: subscription.userId?.toString() ?? userId,
        email: normalizedEmail,
        planId: subscription.planId,
        planName: subscription.planName,
        category: subscription.category as SubscriptionRecord['category'],
        domain: subscription.domain,
        status: subscriptionStatus(subscription.status),
        priceDzd: Number(subscription.priceDzd),
        billingPeriod:
          subscription.billingPeriod as SubscriptionRecord['billingPeriod'],
        renewsAt: day(subscription.renewsAt),
        usage: {
          diskUsedGb: subscription.diskUsedGb,
          mailboxesUsed: subscription.mailboxesUsed,
          databasesUsed: subscription.databasesUsed,
          subdomainsUsed: subdomainsUsed(subscription.websites),
        },
        createdAt: iso(subscription.createdAt),
      })),
      orders: orders.map((order) => ({
        orderId: order.orderId,
        userId: order.userId?.toString(),
        email: order.email,
        fullName: order.fullName ?? '',
        phone: order.phone ?? '',
        planId: order.planId,
        planName: order.planName,
        category: order.category as OrderRecord['category'],
        domainOption: order.domainOption,
        domainName: order.domainName ?? '',
        domainPriceDzd: Number(order.domainPriceDzd),
        totalAmountDzd: Number(order.totalAmountDzd),
        paymentMethod: order.paymentMethod.toLowerCase(),
        receiptRef: order.receiptRef ?? undefined,
        status: orderStatus(order.status),
        createdAt: iso(order.createdAt),
      })),
      tickets: tickets.map((ticket) => ({
        id: ticket.uuid,
        userId,
        email: normalizedEmail,
        subject: ticket.subject,
        message:
          replies.find((reply) => reply.ticketId === ticket.id)?.message ?? '',
        status: ticket.status === 'Answered' ? 'answered' : 'open',
        createdAt: iso(ticket.createdAt),
      })),
    };
  }

  private toRecord(user: {
    uuid: string;
    fullName: string | null;
    email: string;
    phone: string | null;
    passwordHash: string;
    createdAt: unknown;
  }): UserRecord {
    return {
      id: user.uuid,
      fullName: user.fullName ?? '',
      email: user.email,
      phone: user.phone ?? '',
      passwordHash: user.passwordHash,
      createdAt: iso(user.createdAt),
    };
  }
}
