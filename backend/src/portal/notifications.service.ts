import { Injectable } from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';
import { PrismaService } from '../prisma/prisma.service.js';
import { sendBilingualTemplateEmail } from '../lib/mailer.js';
import type { EmailTemplateKey } from '../lib/email-templates.js';
import { formatErrorForLog } from '../common/log-sanitizer.js';

export type NotificationCategory =
  | 'domainExpiration'
  | 'hostingRenewal'
  | 'vpsRenewal'
  | 'invoiceReminders'
  | 'paymentConfirmation'
  | 'serviceSuspension'
  | 'backupNotifications'
  | 'ticketUpdates'
  | 'securityAlerts';

const LOCKED_CATEGORIES = new Set<NotificationCategory>([
  'invoiceReminders',
  'paymentConfirmation',
  'serviceSuspension',
  'securityAlerts',
]);

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async dispatchNotification(input: {
    userId: number;
    toEmail: string;
    category: NotificationCategory;
    type: string;
    title: string;
    message: string;
    data?: Record<string, unknown>;
    emailTemplate?: EmailTemplateKey;
    emailVars?: Record<string, unknown>;
  }): Promise<{ inAppCreated: boolean; emailStatus: string | null }> {
    const profile = await this.prisma.orm.PortalProfile.where({
      userId: input.userId,
    }).first();

    const prefs =
      profile?.notifications && typeof profile.notifications === 'object'
        ? (profile.notifications as Record<
            string,
            { email?: boolean; dashboard?: boolean }
          >)
        : {};
    const catPref = prefs[input.category];
    const isLocked = LOCKED_CATEGORIES.has(input.category);
    const allowDashboard = isLocked ? true : catPref?.dashboard !== false;
    const allowEmail = isLocked ? true : catPref?.email !== false;

    let inAppCreated = false;
    if (allowDashboard) {
      await this.prisma.orm.Notification.create({
        userId: input.userId,
        type: input.type,
        title: input.title,
        message: input.message,
        read: false,
        data: (input.data ?? null) as any,
      });
      inAppCreated = true;
    }

    let emailStatus: string | null = null;
    if (allowEmail && input.emailTemplate) {
      const log = await this.prisma.orm.EmailLog.create({
        userId: input.userId,
        toEmail: input.toEmail,
        fromEmail:
          process.env.BREVO_FROM_EMAIL?.trim() || 'onboarding@virtanis.net',
        subject: input.title,
        status: 'Queued',
        provider: 'brevo',
        metadata: {
          templateKey: input.emailTemplate,
          vars: input.emailVars ?? {},
        } as any,
      });

      try {
        const res = await sendBilingualTemplateEmail({
          to: input.toEmail,
          template: input.emailTemplate,
          vars: input.emailVars ?? {},
          strict: true,
        });
        await this.prisma.orm.EmailLog.where({ id: log.id }).update({
          status: 'Sent',
          providerId: res && 'messageId' in res ? (res.messageId ?? null) : null,
          sentAt: Temporal.Now.instant(),
        });
        emailStatus = 'Sent';
      } catch (err) {
        await this.prisma.orm.EmailLog.where({ id: log.id }).update({
          status: 'Failed',
          errorMessage: formatErrorForLog(err).slice(0, 500),
        });
        emailStatus = 'Failed';
      }
    }

    return { inAppCreated, emailStatus };
  }

  async markRead(
    userId: number,
    notificationId: number,
    read: boolean,
  ): Promise<void> {
    const row = await this.prisma.orm.Notification.where({
      id: notificationId,
      userId,
    }).first();
    if (!row) throw new Error('Notification not found');
    await this.prisma.orm.Notification.where({ id: notificationId }).update({
      read,
    });
  }

  async markAllRead(userId: number): Promise<void> {
    const unread = await this.prisma.orm.Notification.where({
      userId,
      read: false,
    }).all();
    for (const row of unread) {
      await this.prisma.orm.Notification.where({ id: row.id }).update({
        read: true,
      });
    }
  }

  async retryFailedEmail(emailLogId: string): Promise<{ status: string }> {
    const log = await this.prisma.orm.EmailLog.where({
      id: emailLogId,
    }).first();
    if (!log) throw new Error('Email log not found');

    const meta =
      log.metadata && typeof log.metadata === 'object'
        ? (log.metadata as Record<string, unknown>)
        : {};
    const templateKey = meta.templateKey as EmailTemplateKey | undefined;
    const vars =
      meta.vars && typeof meta.vars === 'object'
        ? (meta.vars as Record<string, unknown>)
        : { customerName: log.toName ?? 'Client' };

    try {
      const res = templateKey
        ? await sendBilingualTemplateEmail({
            to: log.toEmail,
            template: templateKey,
            vars,
            strict: true,
          })
        : undefined;
      await this.prisma.orm.EmailLog.where({ id: log.id }).update({
        status: 'Sent',
        providerId: res && 'messageId' in res ? (res.messageId ?? null) : null,
        errorMessage: null,
        sentAt: Temporal.Now.instant(),
      });
      return { status: 'Sent' };
    } catch (err) {
      await this.prisma.orm.EmailLog.where({ id: log.id }).update({
        status: 'Failed',
        errorMessage: formatErrorForLog(err).slice(0, 500),
      });
      throw err;
    }
  }
}
