import { Injectable } from '@nestjs/common';
import { sendRenewalReminderEmail } from '../lib/mailer.js';
import { suspendHostingAccount } from '../lib/providers/hosting-panel.js';
import { PortalRepository } from '../portal/portal.repository.js';

@Injectable()
export class CronService {
  constructor(private readonly portalRepository: PortalRepository) {}

  async runLifecycle() {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const reminderCutoff = new Date(now.getTime() + 7 * 86400000)
      .toISOString()
      .slice(0, 10);

    let suspendedCount = 0;
    let remindersSent = 0;

    await this.portalRepository.mutateSnapshot(
      'usr_demo_virtanis',
      'demo@virtanis.com',
      async (snap) => {
        for (const h of snap.hosting) {
          if (h.status === 'Active' && h.renewsAt < today) {
            const hasUnpaid = snap.invoices.some(
              (i) =>
                i.status === 'Overdue' &&
                i.description.includes(h.primaryDomain),
            );
            if (hasUnpaid) {
              await suspendHostingAccount(h.username);
              h.status = 'Suspended';
              suspendedCount += 1;
            }
          } else if (
            h.status === 'Active' &&
            h.renewsAt >= today &&
            h.renewsAt <= reminderCutoff
          ) {
            await sendRenewalReminderEmail({
              to: snap.user.email,
              customerName: snap.user.fullName,
              serviceName: h.planName,
              domainOrHost: h.primaryDomain,
              renewsAt: h.renewsAt,
              amountDzd: h.priceDzd,
            });
            remindersSent += 1;
          }
        }
        return snap;
      },
    );

    return {
      ok: true,
      checkedAt: today,
      suspendedCount,
      remindersSent,
    };
  }
}
