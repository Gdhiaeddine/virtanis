import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';

import { PrismaService } from '../prisma/prisma.service.js';
import { QueueProducerService } from '../queue/queue.producers.js';
import { formatErrorForLog } from '../common/log-sanitizer.js';

function getRegistrantEmail(domain: any): string {
  const contacts = domain.contacts as any;
  if (contacts && typeof contacts === 'object' && contacts.registrantEmail) {
    return String(contacts.registrantEmail);
  }
  return '';
}

function getRegistrantName(domain: any): string {
  const contacts = domain.contacts as any;
  if (contacts && typeof contacts === 'object' && contacts.registrantName) {
    return String(contacts.registrantName);
  }
  return '';
}

const NOTICE_THRESHOLDS_DAYS = [1, 7, 15, 30] as const;

type NoticeType = '30_days' | '15_days' | '7_days' | '1_day' | 'expired';

/**
 * Domain expiration notice service.
 *
 * Sweeps for domains approaching expiration and sends customer notifications
 * at 30, 15, 7, and 1 day intervals, plus an expired notice. Each notice is
 * recorded in `DomainExpirationNotice` to prevent duplicate sends.
 */
@Injectable()
export class DomainExpirationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queueProducer: QueueProducerService,
  ) {}

  /**
   * Sweeps all active domains and enqueues expiration notices for those
   * approaching or past expiration. Called by the cron scheduler.
   */
  async sweepExpirationNotices(): Promise<{
    checked: number;
    noticesEnqueued: number;
    expiredMarked: number;
  }> {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    const domains = await this.prisma.orm.Domain.where({
      status: 'Active',
    }).all();

    let checked = 0;
    let noticesEnqueued = 0;
    let expiredMarked = 0;

    for (const domain of domains) {
      checked += 1;

      const expiresAt = new Date(
        typeof domain.expiresAt === 'object' && 'epochMilliseconds' in domain.expiresAt
          ? domain.expiresAt.epochMilliseconds
          : domain.expiresAt,
      );
      const daysRemaining = Math.ceil(
        (expiresAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000),
      );

      // Domain already expired
      if (daysRemaining <= 0) {
        await this.sendExpiredNotice(domain);
        expiredMarked += 1;
        continue;
      }

      // Check if a threshold is reached
      const threshold = NOTICE_THRESHOLDS_DAYS.find((d) => daysRemaining <= d);
      if (!threshold) continue;

      const noticeType = `${threshold}_days` as NoticeType;

      // Check if this notice was already sent
      const existing = await this.prisma.orm.DomainExpirationNotice.where({
        domainId: domain.id,
        noticeType,
      }).first();
      if (existing) continue;

      // Record the notice to prevent duplicates
      await this.prisma.orm.DomainExpirationNotice.create({
        domainId: domain.id,
        noticeType,
        emailSent: false,
      } as any);

      // Enqueue expiration notice email
      const noticeEmail =
        getRegistrantEmail(domain) ||
        process.env.SUPPORT_NOTIFICATION_EMAIL?.trim() ||
        '';
      if (noticeEmail) {
        await this.queueProducer.enqueueEmail({
          template: 'domain_expiration',
          to: noticeEmail,
          dedupeKey: `domain-expiration-${domain.id}-${noticeType}`,
          data: {
            customerName: getRegistrantName(domain) || 'Customer',
            domainName: `${domain.name}${domain.tld}`,
            expiresAt: expiresAt.toISOString().slice(0, 10),
            daysRemaining,
            renewalPriceDzd: Number(domain.renewalPriceDzd ?? 0),
            noticeType,
          },
        });
      }

      await this.prisma.orm.DomainExpirationNotice.where({
        domainId: domain.id,
        noticeType,
      }).update({
        emailSent: true,
      });

      noticesEnqueued += 1;
    }

    return { checked, noticesEnqueued, expiredMarked };
  }

  private async sendExpiredNotice(domain: any): Promise<void> {
    // Mark domain as Expired if not already
    if (domain.status !== 'Expired') {
      await this.prisma.orm.Domain.where({ id: domain.id }).update({
        status: 'Expired',
        updatedAt: new Date(),
      });
    }

    // Check if expired notice already sent
    const existing = await this.prisma.orm.DomainExpirationNotice.where({
      domainId: domain.id,
      noticeType: 'expired',
    }).first();
    if (existing) return;

    // Record the notice
    await this.prisma.orm.DomainExpirationNotice.create({
      domainId: domain.id,
      noticeType: 'expired',
      emailSent: false,
    } as any);

    // Enqueue expired notice email
    const expiresAt = new Date(
      typeof domain.expiresAt === 'object' && 'epochMilliseconds' in domain.expiresAt
        ? domain.expiresAt.epochMilliseconds
        : domain.expiresAt,
    );

    const expiredNoticeEmail =
      getRegistrantEmail(domain) ||
      process.env.SUPPORT_NOTIFICATION_EMAIL?.trim() ||
      '';
    if (expiredNoticeEmail) {
      await this.queueProducer.enqueueEmail({
        template: 'domain_expiration',
        to: expiredNoticeEmail,
        dedupeKey: `domain-expired-${domain.id}`,
        data: {
          customerName: getRegistrantName(domain) || 'Customer',
          domainName: `${domain.name}${domain.tld}`,
          expiresAt: expiresAt.toISOString().slice(0, 10),
          daysRemaining: 0,
          renewalPriceDzd: Number(domain.renewalPriceDzd ?? 0),
          noticeType: 'expired',
        },
      });
    }

    await this.prisma.orm.DomainExpirationNotice.where({
      domainId: domain.id,
      noticeType: 'expired',
    }).update({
      emailSent: true,
    });
  }

  /**
   * Get expiration notices for a domain (admin view).
   */
  async getDomainNotices(domainId: string, userId: string | number): Promise<any[]> {
    const numericDomainId = Number(domainId.replace('d_', '') || domainId);
    const numericUserId = typeof userId === 'string' ? Number(userId) : userId;

    // Verify domain ownership
    const domain = await this.prisma.orm.Domain.where({
      id: numericDomainId,
      userId: numericUserId,
    }).first();
    if (!domain) {
      throw new NotFoundException('Domain not found');
    }

    return this.prisma.orm.DomainExpirationNotice.where({
      domainId: numericDomainId,
    }).all();
  }
}
