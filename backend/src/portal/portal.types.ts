export type ServiceStatus =
  'Active' | 'Pending' | 'Suspended' | 'Expired' | 'Provisioning';

export type DomainStatus = string;

export type InvoiceStatus =
  'Paid' | 'Unpaid' | 'Overdue' | 'Cancelled' | 'Refunded';

export type OrderStatus =
  | 'Pending Payment'
  | 'Payment Review'
  | 'Paid'
  | 'Provisioning'
  | 'Active'
  | 'Failed'
  | 'Cancelled';

export type TicketStatus = string;

export type TicketDepartment = string;

export type TicketPriority = 'Low' | 'Normal' | 'High' | 'Urgent';

export type DnsRecordType =
  'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'SRV' | 'CAA';

export type SslStatus = string;

export interface DomainRecord {
  id: string;
  userId: string;
  name: string;
  tld: string;
  registrar: string;
  registeredAt: string;
  expiresAt: string;
  autoRenew: boolean;
  transferLock: boolean;
  status: DomainStatus;
  renewalPriceDzd: number;
  nameservers: string[];
  usingVirtanisNs: boolean;
  contacts: {
    registrantName: string;
    registrantEmail: string;
    registrantPhone: string;
    organization: string;
    adminEmail: string;
    techEmail: string;
  };
  isDemo?: boolean;
}

export interface DnsRecord {
  id: string;
  userId: string;
  domainId: string;
  domainName: string;
  type: DnsRecordType;
  name: string;
  value: string;
  ttl: number;
  priority?: number;
  protected?: boolean;
  isDemo?: boolean;
}

export interface HostingWebsite {
  id: string;
  domain: string;
  kind: 'Primary' | 'Addon' | 'Subdomain';
  documentRoot: string;
  phpVersion: string;
  status: 'Active' | 'Suspended';
}

export interface EmailMailbox {
  id: string;
  userId: string;
  hostingId: string;
  address: string;
  domain: string;
  quotaMb: number;
  usedMb: number;
  status: string; // 'Active' | 'Suspended'
  createdAt: string;
  isDemo?: boolean;
}

export interface HostingDatabase {
  id: string;
  userId: string;
  hostingId: string;
  name: string;
  type: string; // 'MySQL 8.0' | 'PostgreSQL 16' | 'Redis 7'
  username: string;
  createdAt: string;
  isDemo?: boolean;
}

export interface SslCertificate {
  id: string;
  userId: string;
  hostingId?: string;
  domain: string;
  issuer: string;
  type: string;
  issuedAt: string;
  expiresAt: string;
  status: SslStatus;
  autoRenew: boolean;
  isDemo?: boolean;
}

export interface BackupRecord {
  id: string;
  userId: string;
  serviceId: string;
  serviceName: string;
  targetName: string;
  serviceType: string; // 'Web Hosting' | 'VPS'
  createdAt: string;
  sizeGb: number;
  backupType: string; // 'Automated Daily' | 'Pre-Update Snapshot' | 'Manual'
  retentionUntil: string;
  status: string; // 'Available' | 'Restoring' | 'Archived'
  downloadSupported: boolean;
  isDemo?: boolean;
}

export interface HostingServiceRecord {
  id: string;
  userId: string;
  planId: string;
  planName: string;
  primaryDomain: string;
  serverName: string;
  serverLocation: string;
  ipAddress: string;
  status: ServiceStatus;
  createdAt: string;
  renewsAt: string;
  priceDzd: number;
  billingPeriod: string; // 'year' | 'month'
  username: string;
  ftpHost: string;
  ftpPort: number;
  controlPanelUrl: string;
  nameservers: string[];
  diskUsedGb: number;
  diskLimitGb: number;
  softQuota?: boolean;
  trafficUsedGb: number;
  trafficLimitGb: number;
  mailboxesUsed: number;
  mailboxesLimit: number;
  databasesUsed: number;
  databasesLimit: number;
  websites: HostingWebsite[];
  isDemo?: boolean;
}

export interface VpsServerRecord {
  id: string;
  userId: string;
  name: string;
  hostname: string;
  planName: string;
  os: string;
  location: string;
  publicIp: string;
  additionalIps: string[];
  reverseDns: string;
  vcpu: number;
  ramGb: number;
  diskGb: number;
  diskUsedGb: number;
  bandwidthTb: number;
  bandwidthUsedGb: number;
  cpuPercent: number;
  ramPercent: number;
  sshUser: string;
  sshPort: number;
  status: ServiceStatus;
  powerState: string; // 'Running' | 'Stopped' | 'Restarting'
  priceDzd: number;
  renewsAt: string;
  backupSchedule: string;
  createdAt: string;
}

export interface PortalOrderRecord {
  orderId: string;
  userId: string;
  product: string;
  category: 'Web Hosting' | 'VPS' | 'Domain';
  domainName: string;
  amountDzd: number;
  paymentMethod: string;
  paymentStatus: 'Paid' | 'Pending' | 'Review' | 'Failed';
  status: OrderStatus;
  invoiceId: string;
  createdAt: string;
  steps: { label: string; completed: boolean }[];
  isDemo?: boolean;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  userId: string;
  issueDate: string;
  dueDate: string;
  description: string;
  items: { label: string; qty: number; unitPriceDzd: number }[];
  subtotalDzd: number;
  taxDzd: number;
  totalDzd: number;
  status: InvoiceStatus;
  paymentMethod?: string;
  isDemo?: boolean;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  date: string;
  invoiceNumber: string;
  paymentMethod: string; // 'CIB' | 'Edahabia' | 'Bank Transfer' | 'BaridiMob' | 'Bank_Transfer' | 'Chargily'
  amountDzd: number;
  status: string; // 'Succeeded' | 'Pending' | 'Failed'
  reference: string;
  isDemo?: boolean;
}

export interface TicketReply {
  id: string;
  authorName: string;
  authorRole: 'customer' | 'support';
  message: string;
  attachmentName?: string;
  createdAt: string;
}

export interface TicketRecord {
  id: string;
  ticketNumber: string;
  userId: string;
  subject: string;
  department: TicketDepartment;
  relatedService?: string;
  priority: TicketPriority;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  replies: TicketReply[];
  isDemo?: boolean;
}

export interface ActivityEvent {
  id: string;
  userId: string;
  type: 'domain' | 'hosting' | 'invoice' | 'dns' | 'ticket' | 'security';
  title: string;
  detail: string;
  createdAt: string;
  isDemo?: boolean;
}

export interface CustomerProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  companyName: string;
  address: string;
  country: string;
  city: string;
  postalCode: string;
  nifOrTaxId: string;
  twoFactorEnabled: boolean;
  notifications: {
    domainExpiration: { email: boolean; dashboard: boolean };
    hostingRenewal: { email: boolean; dashboard: boolean };
    vpsRenewal: { email: boolean; dashboard: boolean };
    invoiceReminders: { email: boolean; dashboard: boolean; locked: boolean };
    paymentConfirmation: {
      email: boolean;
      dashboard: boolean;
      locked: boolean;
    };
    serviceSuspension: { email: boolean; dashboard: boolean; locked: boolean };
    backupNotifications: { email: boolean; dashboard: boolean };
    ticketUpdates: { email: boolean; dashboard: boolean };
    securityAlerts: { email: boolean; dashboard: boolean; locked: boolean };
  };
}

export interface ActiveSessionRecord {
  id: string;
  device: string;
  browser: string;
  ipAddress: string;
  lastActivity: string;
  current: boolean;
}

export interface SecurityEventRecord {
  id: string;
  event: string;
  ipAddress: string;
  location: string;
  createdAt: string;
}

export interface VpsCapabilities {
  power: boolean;
  console: boolean;
  sshKeys: boolean;
  osReinstall: boolean;
  monitoring: boolean;
  backups: boolean;
}

export interface InAppNotificationRecord {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  data?: Record<string, unknown> | null;
}

export interface PortalSnapshot {
  user: CustomerProfile;
  domains: DomainRecord[];
  dnsRecords: DnsRecord[];
  hosting: HostingServiceRecord[];
  vps: VpsServerRecord[];
  vpsProviderIntegrated?: boolean;
  vpsCapabilities?: VpsCapabilities;
  mailboxes: EmailMailbox[];
  databases: HostingDatabase[];
  sslCertificates: SslCertificate[];
  backups: BackupRecord[];
  orders: PortalOrderRecord[];
  invoices: InvoiceRecord[];
  transactions: TransactionRecord[];
  tickets: TicketRecord[];
  activities: ActivityEvent[];
  notifications?: InAppNotificationRecord[];
  unreadNotificationsCount?: number;
  sessions: ActiveSessionRecord[];
  securityEvents: SecurityEventRecord[];
}
