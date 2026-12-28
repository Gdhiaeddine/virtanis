/**
 * Canonical BullMQ queue names.
 *
 * Eleven primary queues cover every background workload of the platform. Each
 * primary queue has one dead-letter queue that receives jobs whose retries are
 * exhausted, so failures stay inspectable instead of disappearing.
 */
export const QUEUE_NAMES = {
  HOSTING_PROVISIONING: 'hosting-provisioning',
  VPS_PROVISIONING: 'vps-provisioning',
  DOMAIN_OPERATIONS: 'domain-operations',
  PAYMENT_RECONCILIATION: 'payment-reconciliation',
  USAGE_SYNCHRONIZATION: 'usage-synchronization',
  SERVICE_RENEWALS: 'service-renewals',
  EXPIRATION_HANDLING: 'expiration-handling',
  SUSPENSION: 'suspension',
  BACKUP_SYNCHRONIZATION: 'backup-synchronization',
  EMAIL_NOTIFICATIONS: 'email-notifications',
  PROVIDER_HEALTH_CHECKS: 'provider-health-checks',

  HOSTING_PROVISIONING_DLQ: 'hosting-provisioning-dlq',
  VPS_PROVISIONING_DLQ: 'vps-provisioning-dlq',
  DOMAIN_OPERATIONS_DLQ: 'domain-operations-dlq',
  PAYMENT_RECONCILIATION_DLQ: 'payment-reconciliation-dlq',
  USAGE_SYNCHRONIZATION_DLQ: 'usage-synchronization-dlq',
  SERVICE_RENEWALS_DLQ: 'service-renewals-dlq',
  EXPIRATION_HANDLING_DLQ: 'expiration-handling-dlq',
  SUSPENSION_DLQ: 'suspension-dlq',
  BACKUP_SYNCHRONIZATION_DLQ: 'backup-synchronization-dlq',
  EMAIL_NOTIFICATIONS_DLQ: 'email-notifications-dlq',
  PROVIDER_HEALTH_CHECKS_DLQ: 'provider-health-checks-dlq',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

/** Primary queue -> dead-letter queue mapping. */
export const PRIMARY_QUEUES = [
  {
    name: QUEUE_NAMES.HOSTING_PROVISIONING,
    dlqName: QUEUE_NAMES.HOSTING_PROVISIONING_DLQ,
  },
  {
    name: QUEUE_NAMES.VPS_PROVISIONING,
    dlqName: QUEUE_NAMES.VPS_PROVISIONING_DLQ,
  },
  {
    name: QUEUE_NAMES.DOMAIN_OPERATIONS,
    dlqName: QUEUE_NAMES.DOMAIN_OPERATIONS_DLQ,
  },
  {
    name: QUEUE_NAMES.PAYMENT_RECONCILIATION,
    dlqName: QUEUE_NAMES.PAYMENT_RECONCILIATION_DLQ,
  },
  {
    name: QUEUE_NAMES.USAGE_SYNCHRONIZATION,
    dlqName: QUEUE_NAMES.USAGE_SYNCHRONIZATION_DLQ,
  },
  {
    name: QUEUE_NAMES.SERVICE_RENEWALS,
    dlqName: QUEUE_NAMES.SERVICE_RENEWALS_DLQ,
  },
  {
    name: QUEUE_NAMES.EXPIRATION_HANDLING,
    dlqName: QUEUE_NAMES.EXPIRATION_HANDLING_DLQ,
  },
  { name: QUEUE_NAMES.SUSPENSION, dlqName: QUEUE_NAMES.SUSPENSION_DLQ },
  {
    name: QUEUE_NAMES.BACKUP_SYNCHRONIZATION,
    dlqName: QUEUE_NAMES.BACKUP_SYNCHRONIZATION_DLQ,
  },
  {
    name: QUEUE_NAMES.EMAIL_NOTIFICATIONS,
    dlqName: QUEUE_NAMES.EMAIL_NOTIFICATIONS_DLQ,
  },
  {
    name: QUEUE_NAMES.PROVIDER_HEALTH_CHECKS,
    dlqName: QUEUE_NAMES.PROVIDER_HEALTH_CHECKS_DLQ,
  },
] as const;

export type PrimaryQueueName = (typeof PRIMARY_QUEUES)[number]['name'];

export const DLQ_QUEUE_NAMES = PRIMARY_QUEUES.map((entry) => entry.dlqName);

/** All registered queues (primaries + DLQs). */
export const ALL_QUEUE_NAMES: readonly QueueName[] = [
  ...PRIMARY_QUEUES.map((entry) => entry.name),
  ...DLQ_QUEUE_NAMES,
];

export function dlqNameFor(queueName: PrimaryQueueName): QueueName {
  const entry = PRIMARY_QUEUES.find((candidate) => candidate.name === queueName);
  if (!entry) {
    throw new Error(`No DLQ configured for queue ${queueName}`);
  }
  return entry.dlqName;
}

/** Provisioning workflow jobs (hosting or VPS queues). */
export interface ProvisioningWorkflowJob {
  provisioningJobId: number;
  orderId: string;
  dispatchCount: number;
}

/** Input for the synchronous admin/internal provisioning entry point. */
export interface ProvisionServiceJob {
  orderId: string;
  email: string;
  fullName: string;
  planId: string;
  planName: string;
  category: 'web' | 'vps';
  domainName: string;
  totalAmountDzd: number;
  paymentMethod: string;
}

/** Domain registration / DNS operations. */
export interface DnsSyncJob {
  action: 'upsert' | 'delete';
  domainName: string;
  type: string;
  name: string;
  value: string;
  ttl: number;
  priority?: number;
}

export type DomainOperationJob =
  | DnsSyncJob
  | {
      action: 'register' | 'renew' | 'transfer';
      domainName: string;
    };

/** Service renewal reminders (and future renewal execution). */
export interface RenewalReminderJob {
  userId: string;
  email: string;
  fullName: string;
  serviceId: string;
  serviceName: string;
  domainOrHost: string;
  renewsAt: string;
  amountDzd: number;
}

export type ServiceRenewalJob = RenewalReminderJob;

/** Suspension / restoration of a provisioned service. */
export interface SuspendServiceJob {
  suspensionJobId?: string;
  subscriptionId?: number;
  username: string;
  serviceType: 'hosting' | 'vps';
  reason: string;
}

/** Backup verification / synchronization. */
export interface BackupVerificationJob {
  backupId: string;
  customerId: string;
  serviceName: string;
  provider: string;
}

/** Payment reconciliation jobs. */
export type PaymentReconciliationJob =
  | { kind: 'reconcile_payment'; orderId: string; checkoutId: string }
  | { kind: 'sweep' };

/** Usage synchronization jobs. */
export type UsageSynchronizationJob =
  | { kind: 'sync_service'; serviceId: string }
  | { kind: 'sweep' };

/** Expiration handling sweep. */
export interface ExpirationHandlingJob {
  kind: 'sweep';
}

/** Provider health check jobs. */
export type ProviderHealthCheckJob =
  | { kind: 'check_all' }
  | { kind: 'check_provider'; providerId: number };

/** Email notification jobs. */
export type EmailNotificationJob =
  | {
      template: 'provisioned_welcome';
      to: string;
      dedupeKey: string;
      data: {
        customerName: string;
        orderId: string;
        planName: string;
        domainOrHost: string;
        ipAddress: string;
        nameservers: string[];
      };
    }
  | {
      template: 'renewal_reminder';
      to: string;
      dedupeKey: string;
      data: {
        customerName: string;
        serviceName: string;
        domainOrHost: string;
        renewsAt: string;
        amountDzd: number;
      };
    }
  | {
      template: 'provisioning_failed';
      to: string;
      dedupeKey: string;
      data: {
        customerName: string;
        orderId: string;
        domainName: string;
        reason: string;
        attempts: number;
      };
    }
  | {
      template: 'domain_expiration';
      to: string;
      dedupeKey: string;
      data: {
        customerName: string;
        domainName: string;
        expiresAt: string;
        daysRemaining: number;
        renewalPriceDzd: number;
        noticeType: '30_days' | '15_days' | '7_days' | '1_day' | 'expired';
      };
    }
  | {
      template: 'bilingual_template';
      to: string;
      dedupeKey: string;
      data: {
        templateKey: string;
        vars: Record<string, unknown>;
        locale?: 'en' | 'fr' | 'bilingual';
      };
    };

/** DLQ job payload - wraps original job with failure metadata */
export interface DeadLetterJob<T = unknown> {
  originalQueue: string;
  originalJobId: string;
  originalData: T;
  failureReason: string;
  failedAt: string;
  attemptsMade: number;
  stackTrace?: string;
}
