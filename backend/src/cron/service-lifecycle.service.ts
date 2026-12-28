import crypto from 'node:crypto';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';
import { PrismaService } from '../prisma/prisma.service.js';
import { QueueProducerService } from '../queue/queue.producers.js';
import { ProviderRuntimeService } from '../lib/providers/provider-runtime.service.js';
import { formatErrorForLog } from '../common/log-sanitizer.js';
import type { ServiceRenewalJob } from '../queue/queue.types.js';

export const DEFAULT_REMINDER_THRESHOLDS_DAYS = [30, 15, 7, 3, 0] as const;
const RENEWAL_INVOICE_LEAD_DAYS = 14;

@Injectable()
export class ServiceLifecycleService {
  private readonly logger = new Logger(ServiceLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queueProducer: QueueProducerService,
    @Optional() private readonly providerRuntime?: ProviderRuntimeService,
  ) {}

  private millisOf(val: unknown): number {
    if (!val) return NaN;
    if (typeof val === 'object' && val !== null && 'epochMilliseconds' in val) {
      return Number((val as { epochMilliseconds: number }).epochMilliseconds);
    }
    const ms = new Date(String(val)).getTime();
    return Number.isNaN(ms) ? NaN : ms;
  }

  private dayStr(val: unknown): string {
    const ms = this.millisOf(val);
    if (!Number.isFinite(ms)) return new Date().toISOString().slice(0, 10);
    return new Date(ms).toISOString().slice(0, 10);
  }

  /**
   * Idempotently records execution metadata on AutomatedTask rows for
   * observability in /admin/automation/tasks.
   */
  async recordTaskRun(
    nameMatch: string,
    status: 'Active' | 'Failed' | 'Processing',
    summary?: Record<string, unknown>,
  ): Promise<void> {
    try {
      const tasks = await this.prisma.orm.AutomatedTask.where({}).all();
      const target = tasks.find((t) =>
        t.name.toLowerCase().includes(nameMatch.toLowerCase()),
      );
      if (!target) return;
      await this.prisma.orm.AutomatedTask.where({ id: target.id }).update({
        status,
        lastExecution: new Date().toISOString(),
      });
    } catch (err) {
      this.logger.warn(
        `Failed to record task run for ${nameMatch}: ${formatErrorForLog(err)}`,
      );
    }
  }

  /**
   * Transitions Unpaid invoices past dueDate to Overdue, detects upcoming
   * Subscription & VpsServer renewals across configurable thresholds
   * (30, 15, 7, 3, 0 days), generates renewal invoices within the invoice
   * lead window, and enqueues deduplicated reminders.
   */
  async sweepRenewals(): Promise<{
    overdueMarked: number;
    remindersQueued: number;
    invoicesCreated: number;
  }> {
    const nowInstant = Temporal.Now.instant();
    const nowMs = Number(nowInstant.epochMilliseconds);

    // 1. Transition Unpaid invoices past dueDate to Overdue
    const unpaidInvoices = await this.prisma.orm.Invoice.where({
      status: 'Unpaid',
    }).all();
    let overdueMarked = 0;
    for (const inv of unpaidInvoices) {
      if (inv.dueDate && Temporal.Instant.compare(inv.dueDate, nowInstant) < 0) {
        await this.prisma.orm.Invoice.where({ id: inv.id }).update({
          status: 'Overdue',
        });
        overdueMarked += 1;
      }
    }

    const subscriptions = await this.prisma.orm.Subscription.where({
      status: 'Active',
    }).all();

    const reminderJobs: ServiceRenewalJob[] = [];
    let invoicesCreated = 0;

    for (const sub of subscriptions) {
      const renewsMs = this.millisOf(sub.renewsAt);
      if (!Number.isFinite(renewsMs)) continue;
      const daysRemaining = Math.ceil((renewsMs - nowMs) / 86_400_000);
      if (daysRemaining < 0 || daysRemaining > 30) continue;

      const user = sub.userId
        ? await this.prisma.orm.User.where({ id: sub.userId }).first()
        : null;
      if (!user) continue;

      const renewsStr = this.dayStr(sub.renewsAt);
      const amountDzd = Number(sub.priceDzd ?? 0);

      // Generate renewal invoice if within lead window
      if (daysRemaining <= RENEWAL_INVOICE_LEAD_DAYS) {
        const created = await this.ensureRenewalInvoice({
          subscriptionId: sub.id,
          userId: user.id,
          serviceType: sub.category === 'vps' ? 'VPS' : 'HOSTING',
          planName: sub.planName,
          domainOrHost: sub.domain,
          amountDzd,
          dueDate: sub.renewsAt,
        });
        if (created) invoicesCreated += 1;
      }

      // Match configurable reminder thresholds (30, 15, 7, 3, 0)
      const matchedThreshold = DEFAULT_REMINDER_THRESHOLDS_DAYS.find(
        (t) => daysRemaining === t || (t === 7 && daysRemaining <= 7 && daysRemaining > 3),
      );
      if (matchedThreshold !== undefined) {
        reminderJobs.push({
          userId: user.uuid,
          email: user.email,
          fullName: user.fullName ?? user.email,
          serviceId: `${sub.uuid}-d${matchedThreshold}`,
          serviceName: sub.planName,
          domainOrHost: sub.domain,
          renewsAt: renewsStr,
          amountDzd,
        });
      }
    }

    if (reminderJobs.length > 0) {
      await this.queueProducer.scheduleBulkRenewalReminders(reminderJobs);
    }

    const summary = {
      overdueMarked,
      remindersQueued: reminderJobs.length,
      invoicesCreated,
    };
    await this.recordTaskRun('renewal', 'Active', summary);
    return summary;
  }

  /**
   * Idempotently creates a RenewalJob + Invoice + InvoiceItem for an upcoming
   * subscription renewal if none exists for this due date.
   */
  async ensureRenewalInvoice(input: {
    subscriptionId: number;
    userId: number;
    serviceType: 'HOSTING' | 'VPS' | 'DOMAIN';
    planName: string;
    domainOrHost: string;
    amountDzd: number;
    dueDate: any;
  }): Promise<number | null> {
    const existingJobs = await this.prisma.orm.RenewalJob.where({
      subscriptionId: input.subscriptionId,
    }).all();
    const activeRenewal = existingJobs.find(
      (j) => j.status === 'Pending' || j.status === 'Processing',
    );
    if (activeRenewal?.invoiceId) {
      return null;
    }

    const invNum = `INV-${new Date().toISOString().slice(0, 7).replace('-', '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const subtotal = Math.max(0, input.amountDzd);
    const tax = 0;
    const total = subtotal + tax;

    const invoice = await this.prisma.orm.Invoice.create({
      invoiceNumber: invNum,
      userId: input.userId,
      issueDate: Temporal.Now.instant(),
      dueDate: input.dueDate ?? Temporal.Now.instant(),
      description: `Renewal: ${input.planName} (${input.domainOrHost})`,
      items: [
        {
          label: `${input.planName} (${input.domainOrHost}) Renewal`,
          qty: 1,
          unitDzd: subtotal,
          totalDzd: total,
        },
      ] as any,
      subtotalDzd: String(subtotal),
      taxDzd: String(tax),
      totalDzd: String(total),
      currency: 'DZD',
      status: 'Unpaid',
    });

    await this.prisma.orm.InvoiceItem.create({
      invoiceId: invoice.id,
      description: `${input.planName} (${input.domainOrHost}) Renewal`,
      quantity: 1,
      unitPriceDzd: String(subtotal),
      taxDzd: String(tax),
      totalDzd: String(total),
      currency: 'DZD',
    });

    await this.prisma.orm.RenewalJob.create({
      subscriptionId: input.subscriptionId,
      serviceType: input.serviceType,
      scheduledAt: input.dueDate ?? Temporal.Now.instant(),
      status: 'Pending',
      invoiceId: invoice.id,
    });

    return invoice.id;
  }

  /**
   * Extends a subscription's renewsAt date and restores suspended services
   * once a linked renewal invoice is confirmed Paid.
   */
  async applyConfirmedRenewal(invoiceId: number): Promise<{
    extended: boolean;
    restored: boolean;
  }> {
    const jobs = await this.prisma.orm.RenewalJob.where({
      invoiceId,
    }).all();
    const pendingJob = jobs.find((j) => j.status !== 'Completed');
    if (!pendingJob) return { extended: false, restored: false };

    const sub = await this.prisma.orm.Subscription.where({
      id: pendingJob.subscriptionId,
    }).first();
    if (!sub) return { extended: false, restored: false };

    const baseMs = Math.max(Date.now(), this.millisOf(sub.renewsAt) || Date.now());
    const nextDate = new Date(baseMs);
    if (sub.billingPeriod === 'month') {
      nextDate.setMonth(nextDate.getMonth() + 1);
    } else {
      nextDate.setFullYear(nextDate.getFullYear() + 1);
    }
    const nextInstant = Temporal.Instant.from(nextDate.toISOString());

    const wasSuspended = sub.status === 'Suspended' || sub.status === 'Expired';
    await this.prisma.orm.Subscription.where({ id: sub.id }).update({
      renewsAt: nextInstant,
      status: 'Active',
      updatedAt: new Date(),
    });

    let restored = false;
    if (wasSuspended) {
      const hostingRows = await this.prisma.orm.HostingService.where({
        subscriptionId: sub.id,
      }).all();
      for (const hs of hostingRows) {
        if (hs.providerId && hs.providerRef && this.providerRuntime) {
          try {
            await this.providerRuntime.unsuspendAccount(
              hs.providerId,
              hs.providerRef,
            );
          } catch (err) {
            this.logger.warn(
              `Provider unsuspend failed for ${hs.providerRef}: ${formatErrorForLog(err)}`,
            );
          }
        }
        await this.prisma.orm.HostingService.where({ id: hs.id }).update({
          status: 'Active',
        });
        await this.prisma.orm.ServiceEvent.create({
          serviceId: hs.id,
          eventType: 'STATUS_CHANGED',
          title: 'Service restored after confirmed renewal payment',
          description: `Invoice #${invoiceId} confirmed paid; next renewal ${nextDate.toISOString().slice(0, 10)}`,
          severity: 'Info',
          source: 'System',
          metadata: { invoiceId, nextRenewsAt: nextDate.toISOString() } as any,
        });
        restored = true;
      }
    }

    await this.prisma.orm.RenewalJob.where({ id: pendingJob.id }).update({
      status: 'Completed',
      completedAt: Temporal.Now.instant(),
    });

    return { extended: true, restored };
  }

  /**
   * Checks SSL certificates expiring within 30 days and triggers AutoSSL
   * renewal where linked to a provider-managed hosting service.
   */
  async sweepSslExpirations(): Promise<{
    checked: number;
    expiringSoon: number;
    autoSslTriggered: number;
  }> {
    const certs = await this.prisma.orm.SslCertificate.where({}).all();
    const nowMs = Date.now();
    let expiringSoon = 0;
    let autoSslTriggered = 0;

    for (const cert of certs) {
      const expMs = this.millisOf(cert.expiresAt);
      if (!Number.isFinite(expMs)) continue;
      const daysLeft = Math.ceil((expMs - nowMs) / 86_400_000);
      if (daysLeft > 30) continue;

      expiringSoon += 1;
      if (cert.autoRenew && cert.subscriptionId && this.providerRuntime) {
        const hs = await this.prisma.orm.HostingService.where({
          subscriptionId: cert.subscriptionId,
        }).first();
        if (hs?.providerId && hs.providerRef) {
          try {
            await this.providerRuntime.enableAutoSsl(
              hs.providerId,
              hs.providerRef,
            );
            autoSslTriggered += 1;
          } catch (err) {
            this.logger.warn(
              `AutoSSL sweep failed for ${cert.domain}: ${formatErrorForLog(err)}`,
            );
          }
        }
      }
    }

    const summary = {
      checked: certs.length,
      expiringSoon,
      autoSslTriggered,
    };
    await this.recordTaskRun('ssl', 'Active', summary);
    return summary;
  }

  /**
   * Synchronizes online provider accounts with local HostingProvider records.
   */
  async sweepProviderAccountSync(): Promise<{
    providersChecked: number;
    accountsDiscovered: number;
  }> {
    const providers = await this.prisma.orm.HostingProvider.where({
      connectionStatus: 'Online',
    }).all();
    let providersChecked = 0;
    let accountsDiscovered = 0;

    for (const prv of providers) {
      if (prv.providerKind !== 'plus_datacenter' || !this.providerRuntime) continue;
      providersChecked += 1;
      try {
        const res = await this.providerRuntime.listAccounts(prv.id);
        accountsDiscovered += res.accounts.length;
        await this.prisma.orm.HostingProvider.where({ id: prv.id }).update({
          activeServices: res.accounts.length,
          lastSync: new Date().toISOString(),
        });
      } catch (err) {
        this.logger.warn(
          `Provider account sync failed for ${prv.name}: ${formatErrorForLog(err)}`,
        );
      }
    }

    const summary = { providersChecked, accountsDiscovered };
    await this.recordTaskRun('provider', 'Active', summary);
    return summary;
  }
}
