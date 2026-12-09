import { Injectable } from '@nestjs/common';
import { PortalRepository } from '../portal/portal.repository.js';
import { RenewalReminderProcessor } from '../queue/processors/renewal-reminder.processor.js';
import { SuspendServiceProcessor } from '../queue/processors/suspend-service.processor.js';
import type { RenewalReminderJob, SuspendServiceJob } from '../queue/queue.types.js';

@Injectable()
export class CronService {
  constructor(
    private readonly portalRepository: PortalRepository,
    private readonly renewalProcessor: RenewalReminderProcessor,
    private readonly suspendProcessor: SuspendServiceProcessor,
  ) {}

  async runLifecycle() {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const reminderCutoff = new Date(now.getTime() + 7 * 86400000)
      .toISOString()
      .slice(0, 10);

    const renewalJobs: RenewalReminderJob[] = [];
    const suspendJobs: SuspendServiceJob[] = [];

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
              suspendJobs.push({
                username: h.username,
                serviceType: 'hosting',
                reason: `Overdue renewal for ${h.primaryDomain}`,
              });
            }
          } else if (
            h.status === 'Active' &&
            h.renewsAt >= today &&
            h.renewsAt <= reminderCutoff
          ) {
            renewalJobs.push({
              userId: 'usr_demo_virtanis',
              email: snap.user.email,
              fullName: snap.user.fullName,
              serviceId: h.id,
              serviceName: h.planName,
              domainOrHost: h.primaryDomain,
              renewsAt: h.renewsAt,
              amountDzd: h.priceDzd,
            });
          }
        }

        // Also check VPS
        for (const v of snap.vps) {
          if (v.status === 'Active' && v.renewsAt < today) {
            const hasUnpaid = snap.invoices.some(
              (i) =>
                i.status === 'Overdue' &&
                i.description.includes(v.hostname),
            );
            if (hasUnpaid) {
              suspendJobs.push({
                username: v.id,
                serviceType: 'vps',
                reason: `Overdue renewal for ${v.hostname}`,
              });
            }
          } else if (
            v.status === 'Active' &&
            v.renewsAt >= today &&
            v.renewsAt <= reminderCutoff
          ) {
            renewalJobs.push({
              userId: 'usr_demo_virtanis',
              email: snap.user.email,
              fullName: snap.user.fullName,
              serviceId: v.id,
              serviceName: v.planName,
              domainOrHost: v.hostname,
              renewsAt: v.renewsAt,
              amountDzd: v.priceDzd,
            });
          }
        }

        return snap;
      },
    );

    // Enqueue jobs
    if (renewalJobs.length > 0) {
      await this.renewalProcessor.scheduleBulkReminders(renewalJobs);
    }
    for (const job of suspendJobs) {
      await this.suspendProcessor.scheduleSuspend(job);
    }

    return {
      ok: true,
      checkedAt: today,
      suspendedCount: suspendJobs.length,
      remindersSent: renewalJobs.length,
      suspendedJobs: suspendJobs,
      renewalJobs,
    };
  }
}
