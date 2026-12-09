/** Queue names */
export const QUEUE_NAMES = {
  RENEWAL_REMINDERS: 'renewal-reminders',
  SUSPEND_SERVICES: 'suspend-services',
  PROVISION_SERVICES: 'provision-services',
  DNS_SYNC: 'dns-sync',
  BACKUP_VERIFICATION: 'backup-verification',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

/** Job data types */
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

export interface SuspendServiceJob {
  username: string;
  serviceType: 'hosting' | 'vps';
  reason: string;
}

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

export interface DnsSyncJob {
  action: 'upsert' | 'delete';
  domainName: string;
  type: string;
  name: string;
  value: string;
  ttl: number;
  priority?: number;
}

export interface BackupVerificationJob {
  backupId: string;
  customerId: string;
  serviceName: string;
  provider: string;
}