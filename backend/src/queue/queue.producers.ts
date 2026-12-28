import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  QUEUE_NAMES,
  type BackupVerificationJob,
  type DomainOperationJob,
  type EmailNotificationJob,
  type PaymentReconciliationJob,
  type ProviderHealthCheckJob,
  type ProvisioningWorkflowJob,
  type ServiceRenewalJob,
  type SuspendServiceJob,
  type UsageSynchronizationJob,
} from './queue.types.js';

export function safeJobIdPart(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '-');
}

/** BullMQ job id for one persisted provisioning dispatch. */
export function provisioningJobId(
  orderId: string,
  dispatchCount: number,
): string {
  return `provision-${safeJobIdPart(orderId)}-${dispatchCount}`;
}

/**
 * Default BullMQ job options applied to every administrative/provisioning job.
 *
 * - `attempts` + `backoff`: retry temporary provider failures with exponential
 *   backoff instead of failing immediately.
 * - `timeout`: hard per-attempt timeout so a stuck worker never holds a job
 *   forever; BullMQ treats a timeout as a failure and will retry.
 * - `removeOnComplete`/`removeOnFail`: prevent unbounded job history growth.
 */
export const QUEUE_JOB_DEFAULTS = {
  attempts: 5,
  backoff: { type: 'exponential' as const, delay: 10_000 },
  timeout: 5 * 60_000,
  removeOnComplete: 100,
  removeOnFail: 500,
} as const;

/** Shorter timeout for lightweight email / health-check jobs. */
export const LIGHT_JOB_DEFAULTS = {
  ...QUEUE_JOB_DEFAULTS,
  timeout: 2 * 60_000,
  removeOnComplete: 500,
} as const;

/**
 * Producer-side access to every BullMQ queue.
 *
 * Only this service (and the queues it owns) is available to the API process;
 * processors and workers live exclusively in `QueueProcessorsModule`. Keeping
 * the write side separate means an API instance can never consume a job and
 * the worker instances own all job execution.
 */
@Injectable()
export class QueueProducerService {
  constructor(
    @InjectQueue(QUEUE_NAMES.HOSTING_PROVISIONING)
    private readonly hostingProvisioning: Queue<ProvisioningWorkflowJob>,
    @InjectQueue(QUEUE_NAMES.VPS_PROVISIONING)
    private readonly vpsProvisioning: Queue<ProvisioningWorkflowJob>,
    @InjectQueue(QUEUE_NAMES.DOMAIN_OPERATIONS)
    private readonly domainOperations: Queue<DomainOperationJob>,
    @InjectQueue(QUEUE_NAMES.PAYMENT_RECONCILIATION)
    private readonly paymentReconciliation: Queue<PaymentReconciliationJob>,
    @InjectQueue(QUEUE_NAMES.USAGE_SYNCHRONIZATION)
    private readonly usageSynchronization: Queue<
      { kind: 'sync_service'; serviceId: string } | { kind: 'sweep' }
    >,
    @InjectQueue(QUEUE_NAMES.SERVICE_RENEWALS)
    private readonly serviceRenewals: Queue<ServiceRenewalJob>,
    @InjectQueue(QUEUE_NAMES.EXPIRATION_HANDLING)
    private readonly expirationHandling: Queue<{ kind: 'sweep' }>,
    @InjectQueue(QUEUE_NAMES.SUSPENSION)
    private readonly suspension: Queue<SuspendServiceJob>,
    @InjectQueue(QUEUE_NAMES.BACKUP_SYNCHRONIZATION)
    private readonly backupSynchronization: Queue<BackupVerificationJob>,
    @InjectQueue(QUEUE_NAMES.EMAIL_NOTIFICATIONS)
    private readonly emailNotifications: Queue<EmailNotificationJob>,
    @InjectQueue(QUEUE_NAMES.PROVIDER_HEALTH_CHECKS)
    private readonly providerHealthChecks: Queue<
      { kind: 'check_all' } | { kind: 'check_provider'; providerId: number }
    >,
  ) {}

  /**
   * Enqueues one provisioning workflow job. The BullMQ job id is derived from
   * the order and the persisted dispatch counter, so duplicate triggers for
   * the same dispatch collapse into a single job while a deliberate retry
   * (counter incremented in the database) always gets a fresh job.
   */
  async enqueueProvisioning(input: {
    provisioningJobId: number;
    orderId: string;
    category: 'hosting' | 'vps';
    dispatchCount: number;
  }): Promise<void> {
    const data: ProvisioningWorkflowJob = {
      provisioningJobId: input.provisioningJobId,
      orderId: input.orderId,
      dispatchCount: input.dispatchCount,
    };
    const options = {
      ...QUEUE_JOB_DEFAULTS,
      jobId: provisioningJobId(input.orderId, input.dispatchCount),
    };
    if (input.category === 'vps') {
      await this.vpsProvisioning.add('provision-vps', data, options);
    } else {
      await this.hostingProvisioning.add('provision-hosting', data, options);
    }
  }

  async enqueueEmail(data: EmailNotificationJob): Promise<void> {
    await this.emailNotifications.add(`email-${data.template}`, data, {
      ...LIGHT_JOB_DEFAULTS,
      jobId: `email-${safeJobIdPart(data.dedupeKey)}`,
    });
  }

  async scheduleRenewalReminder(
    data: ServiceRenewalJob,
    delayMs?: number,
  ): Promise<void> {
    await this.serviceRenewals.add('send-reminder', data, {
      ...LIGHT_JOB_DEFAULTS,
      delay: delayMs ?? 0,
      jobId: `renewal-${safeJobIdPart(data.serviceId)}-${safeJobIdPart(data.renewsAt)}`,
    });
  }

  async scheduleBulkRenewalReminders(
    reminders: ServiceRenewalJob[],
  ): Promise<void> {
    if (reminders.length === 0) return;
    await this.serviceRenewals.addBulk(
      reminders.map((reminder) => ({
        name: 'send-reminder',
        data: reminder,
        opts: {
          ...LIGHT_JOB_DEFAULTS,
          jobId: `renewal-${safeJobIdPart(reminder.serviceId)}-${safeJobIdPart(reminder.renewsAt)}`,
        },
      })),
    );
  }

  async scheduleSuspend(data: SuspendServiceJob): Promise<void> {
    await this.suspension.add('suspend-service', data, {
      ...QUEUE_JOB_DEFAULTS,
      jobId: `suspend-${data.serviceType}-${safeJobIdPart(data.username)}`,
    });
  }

  async scheduleDomainOperation(data: DomainOperationJob): Promise<void> {
    const scope =
      'type' in data && data.name
        ? `${data.domainName}-${data.type}-${data.name}`
        : data.domainName;
    await this.domainOperations.add(data.action, data, {
      ...QUEUE_JOB_DEFAULTS,
      jobId: `domain-${data.action}-${safeJobIdPart(scope)}`,
    });
  }

  async scheduleBackupSynchronization(
    data: BackupVerificationJob,
  ): Promise<void> {
    await this.backupSynchronization.add('verify-backup', data, {
      ...QUEUE_JOB_DEFAULTS,
      jobId: `backup-verify-${safeJobIdPart(data.backupId)}`,
    });
  }

  async enqueuePaymentReconciliation(
    data: PaymentReconciliationJob,
  ): Promise<void> {
    const jobId =
      data.kind === 'reconcile_payment'
        ? `reconcile-${safeJobIdPart(data.orderId)}-${safeJobIdPart(data.checkoutId)}`
        : undefined;
    await this.paymentReconciliation.add(data.kind, data, {
      ...QUEUE_JOB_DEFAULTS,
      ...(jobId ? { jobId } : {}),
    });
  }

  async enqueueUsageSync(
    data: { kind: 'sync_service'; serviceId: string } | { kind: 'sweep' },
  ): Promise<void> {
    await this.usageSynchronization.add(
      data.kind,
      data,
      data.kind === 'sync_service'
        ? {
            ...QUEUE_JOB_DEFAULTS,
            jobId: `usage-sync-${safeJobIdPart(data.serviceId)}-${Math.floor(Date.now() / 60_000)}`,
          }
        : { ...QUEUE_JOB_DEFAULTS },
    );
  }

  async enqueueExpirationSweep(): Promise<void> {
    await this.expirationHandling.add(
      'sweep',
      { kind: 'sweep' },
      { ...QUEUE_JOB_DEFAULTS },
    );
  }

  async enqueueProviderHealthCheck(
    data: { kind: 'check_all' } | { kind: 'check_provider'; providerId: number },
  ): Promise<void> {
    await this.providerHealthChecks.add(data.kind, data, {
      ...LIGHT_JOB_DEFAULTS,
    });
  }

  async triggerTaskNow(taskName: string): Promise<string> {
    const lower = taskName.toLowerCase();
    if (lower.includes('renewal')) {
      await this.serviceRenewals.add('daily-sweep', {} as any, { ...LIGHT_JOB_DEFAULTS });
      return 'service-renewals:daily-sweep';
    }
    if (lower.includes('expir')) {
      await this.expirationHandling.add('sweep', { kind: 'sweep' }, { ...LIGHT_JOB_DEFAULTS });
      return 'expiration-handling:sweep';
    }
    if (lower.includes('payment') || lower.includes('reconcil')) {
      await this.paymentReconciliation.add('sweep', { kind: 'sweep' }, { ...LIGHT_JOB_DEFAULTS });
      return 'payment-reconciliation:sweep';
    }
    if (lower.includes('usage')) {
      await this.usageSynchronization.add('sweep', { kind: 'sweep' }, { ...LIGHT_JOB_DEFAULTS });
      return 'usage-synchronization:sweep';
    }
    if (lower.includes('backup')) {
      await this.backupSynchronization.add('sweep', {} as any, { ...LIGHT_JOB_DEFAULTS });
      return 'backup-synchronization:sweep';
    }
    if (lower.includes('ssl')) {
      await this.serviceRenewals.add('ssl-sweep', {} as any, { ...LIGHT_JOB_DEFAULTS });
      return 'service-renewals:ssl-sweep';
    }
    if (lower.includes('account') || lower.includes('provider')) {
      await this.providerHealthChecks.add('account-sync-sweep', { kind: 'check_all' }, { ...LIGHT_JOB_DEFAULTS });
      return 'provider-health-checks:account-sync-sweep';
    }
    await this.providerHealthChecks.add('check_all', { kind: 'check_all' }, { ...LIGHT_JOB_DEFAULTS });
    return 'provider-health-checks:check_all';
  }

  /**
   * Registers the repeatable maintenance jobs. Called once by the worker
   * process (`ScheduledJobsService`), never by the API.
   */
  async registerRepeatableJobs(): Promise<void> {
    await this.paymentReconciliation.upsertJobScheduler(
      'payment-reconciliation-sweep',
      { every: 5 * 60_000 },
      { name: 'sweep', data: { kind: 'sweep' } },
    );
    await this.usageSynchronization.upsertJobScheduler(
      'usage-synchronization-sweep',
      { every: 6 * 60 * 60_000 },
      { name: 'sweep', data: { kind: 'sweep' } },
    );
    await this.expirationHandling.upsertJobScheduler(
      'expiration-handling-sweep',
      { every: 60 * 60_000 },
      { name: 'sweep', data: { kind: 'sweep' } },
    );
    await this.providerHealthChecks.upsertJobScheduler(
      'provider-health-check-sweep',
      { every: 5 * 60_000 },
      { name: 'check_all', data: { kind: 'check_all' } },
    );
    await this.serviceRenewals.upsertJobScheduler(
      'daily-renewal-sweep',
      { every: 24 * 60 * 60_000 },
      { name: 'daily-sweep', data: {} as any },
    );
    await this.serviceRenewals.upsertJobScheduler(
      'ssl-expiration-check-sweep',
      { every: 24 * 60 * 60_000 },
      { name: 'ssl-sweep', data: {} as any },
    );
    await this.providerHealthChecks.upsertJobScheduler(
      'provider-account-sync-sweep',
      { every: 6 * 60 * 60_000 },
      { name: 'account-sync-sweep', data: { kind: 'check_all' } },
    );
    await this.backupSynchronization.upsertJobScheduler(
      'backup-synchronization-sweep',
      { every: 12 * 60 * 60_000 },
      { name: 'sweep', data: {} as any },
    );
  }
}
