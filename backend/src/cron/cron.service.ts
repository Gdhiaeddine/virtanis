import { Injectable } from '@nestjs/common';
import { PortalRepository } from '../portal/portal.repository.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { QueueProducerService } from '../queue/queue.producers.js';
import type { SuspendServiceJob, ServiceRenewalJob } from '../queue/queue.types.js';
import { Temporal } from 'temporal-polyfill';
import { DomainExpirationService } from '../domains/domain-expiration.service.js';

@Injectable()
export class CronService {
  constructor(
    private readonly portalRepository: PortalRepository,
    private readonly queueProducer: QueueProducerService,
    private readonly prisma: PrismaService,
    private readonly domainExpiration: DomainExpirationService,
  ) {}

  async runLifecycle() {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const reminderCutoff = new Date(now.getTime() + 7 * 86400000)
      .toISOString()
      .slice(0, 10);

    const renewalJobs: ServiceRenewalJob[] = [];
    const suspendJobs: SuspendServiceJob[] = [];

    // Auto-transition unpaid invoices past due date to Overdue
    const unpaidInvoices = await this.prisma.orm.Invoice.where({
      status: 'Unpaid',
    }).all();
    const nowInstant = Temporal.Now.instant();
    for (const inv of unpaidInvoices) {
      const dueDate = inv.dueDate;
      if (dueDate && Temporal.Instant.compare(dueDate, nowInstant) < 0) {
        await this.prisma.orm.Invoice.where({ id: inv.id }).update({
          status: 'Overdue',
        });
      }
    }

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

    // Enqueue jobs through the shared producer service (worker owns consumers).
    if (renewalJobs.length > 0) {
      await this.queueProducer.scheduleBulkRenewalReminders(renewalJobs);
    }
    for (const job of suspendJobs) {
      await this.queueProducer.scheduleSuspend(job);
    }

    // Domain expiration sweep: send notices for domains approaching expiration
    const domainExpiration = await this.domainExpiration.sweepExpirationNotices();

    return {
      ok: true,
      checkedAt: today,
      suspendedCount: suspendJobs.length,
      remindersSent: renewalJobs.length,
      suspendedJobs: suspendJobs,
      renewalJobs,
      domainExpiration,
    };
  }
}
