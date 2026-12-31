import type { UserRole } from '../auth/session.js';

export type AdminStatus =
  | 'Active'
  | 'Pending'
  | 'Processing'
  | 'Failed'
  | 'Suspended'
  | 'Expired'
  | 'Paid'
  | 'Unpaid'
  | 'Online'
  | 'Offline'
  | 'Warning'
  | 'Maintenance'
  | 'Open'
  | 'Answered'
  | 'Closed'
  | 'Queued'
  | 'Completed'
  | 'Retrying'
  | 'Cancelled';

export interface AdminCustomer {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  country: string;
  address: string;
  groupId: string;
  groupName: string;
  registeredAt: string;
  lastLogin: string;
  activeServices: number;
  totalSpendingDzd: number;
  status: string; // 'Active' | 'Inactive' | 'Suspended' | 'Unverified'
  riskFlag: string; // 'None' | 'Low' | 'High'
  internalNotes: string[];
}

export interface CustomerGroup {
  id: string;
  name: string;
  description: string;
  discountPercent: number;
  customerCount: number;
}

export interface AdminService {
  id: string;
  providerResourceId: string;
  customerId: string;
  customerName: string;
  name: string;
  type: string; // 'Web Hosting' | 'VPS' | 'Domain' | 'Email'
  providerName: string;
  serverName: string;
  domainOrHost: string;
  startDate: string;
  nextDueDate: string;
  sellingPriceDzd: number;
  supplierCostDzd: number;
  diskUsedGb?: number;
  diskLimitGb?: number;
  softQuota?: boolean;
  status: string; // 'Active' | 'Pending' | 'Suspended' | 'Expired' | 'Provisioning'
}

export interface AdminDomain {
  id: string;
  registrarDomainId: string;
  domain: string;
  customerId: string;
  customerName: string;
  registrar: string;
  registeredAt: string;
  expiresAt: string;
  autoRenew: boolean;
  locked: boolean;
  nameservers: string[];
  dnsProvider: string;
  dnssecEnabled: boolean;
  purchasePriceDzd: number;
  sellingPriceDzd: number;
  renewalPriceDzd: number;
  status: string; // 'Active' | 'Expiring Soon' | 'Pending' | 'Failed'
}

export interface AdminVps {
  id: string;
  providerResourceId: string;
  customerId: string;
  customerName: string;
  hostname: string;
  provider: string;
  location: string;
  ipAddress: string;
  cpu: number;
  ramGb: number;
  storageGb: number;
  os: string;
  powerState: string; // 'Online' | 'Offline'
  status: string; // 'Active' | 'Suspended' | 'Pending'
  renewalDate: string;
  sellingPriceDzd: number;
  supplierCostDzd: number;
}

export interface AdminEmailService {
  id: string;
  customerId: string;
  customerName: string;
  domain: string;
  mailboxCount: number;
  storageUsedGb: number;
  storageLimitGb: number;
  provider: string;
  abuseWarning?: string;
  status: string; // 'Active' | 'Suspended'
}

export interface AdminSslCert {
  id: string;
  domain: string;
  customerId: string;
  customerName: string;
  certType: string;
  provider: string;
  issueDate: string;
  expirationDate: string;
  status: string; // 'Active' | 'Expiring' | 'Expired' | 'Failed'
}

export interface AdminBackup {
  id: string;
  customerId: string;
  customerName: string;
  serviceName: string;
  backupType: string; // 'Automated Daily' | 'Manual Snapshot' | 'Pre-Upgrade'
  provider: string;
  backupDate: string;
  sizeGb: number;
  retentionDate: string;
  status: string; // 'Completed' | 'Failed' | 'Processing'
}

export interface AdminOrder {
  orderId: string;
  customerId: string;
  customerName: string;
  product: string;
  domain: string;
  amountDzd: number;
  paymentMethod: 'CIB' | 'Edahabia' | 'BaridiMob' | 'Bank Transfer';
  paymentStatus: 'Paid' | 'Pending' | 'Verification' | 'Failed';
  provisioningStatus:
    'Completed' | 'Queued' | 'Processing' | 'Failed' | 'Cancelled';
  /** Order lifecycle state machine status. */
  status:
    | 'Pending_Payment'
    | 'Payment_Review'
    | 'Paid'
    | 'Provisioning'
    | 'Active'
    | 'Payment_Failed'
    | 'Provisioning_Failed'
    | 'Cancelled'
    | 'Refund_Pending'
    | 'Refunded'
    | 'Suspended'
    | 'Expired';
  createdAt: string;
  providerResponse: string;
  internalNotes: string;
}

export interface AdminInvoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  description: string;
  issueDate: string;
  dueDate: string;
  subtotalDzd: number;
  taxDzd: number;
  amountDzd: number;
  status:
    | 'Paid'
    | 'Unpaid'
    | 'Overdue'
    | 'Cancelled'
    | 'Refunded';
  paymentEvidence?: string;
  // Algerian tax compliance fields
  tvaNumber?: string | null;
  nifNumber?: string | null;
  rcNumber?: string | null;
  taxRate?: number | null;
  taxExempt?: boolean | null;
  taxNote?: string | null;
  currency?: string;
}

export interface PaymentVerificationItem {
  id: string;
  customerId: string;
  customerName: string;
  orderId: string;
  invoiceId: string;
  paymentMethod: 'BaridiMob' | 'Bank Transfer' | 'CCP';
  amountDzd: number;
  submittedAt: string;
  receiptFile: string;
  reference: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Info Requested';
  /** Staff member who reviewed the verification (set on approve/reject). */
  reviewedBy: string | null;
  /** Staff name who reviewed. */
  reviewedByName: string | null;
  /** ISO timestamp when the review decision was made. */
  reviewedAt: string | null;
  /** Staff notes on the decision. */
  reviewNotes: string | null;
}

export interface AdminTransaction {
  id: string;
  customerName: string;
  invoiceNumber: string;
  paymentMethod: string;
  amountDzd: number;
  date: string;
  status: 'Paid' | 'Pending' | 'Failed';
  reference: string;
}

export interface RefundRequest {
  id: string;
  customerName: string;
  transactionId: string;
  amountDzd: number;
  reason: string;
  requestDate: string;
  status: string; // 'Pending' | 'Approved' | 'Rejected' | 'Processed'
  evidence: string | null;
}

export interface AdminProduct {
  id: string;
  name: string;
  category: 'Shared Hosting' | 'Domains' | 'VPS' | 'Email Services' | 'Add-ons';
  description: string;
  sellingPriceDzd: number;
  billingPeriod: 'year' | 'month';
  supplierCostDzd: number;
  providerName: string;
  activeSubscribers: number;
  enabled: boolean;
  specsSummary: string;
  diskGb: number;
  bandwidthGb: number;
  websites: number;
  mailboxes: number;
  databases: number;
  subdomains: number;
  ftpAccounts: number;
  inodes: number;
  nodejs: boolean;
  redis: boolean;
  ssl: boolean;
  backups: boolean;
  popular: boolean;
  providerPackageName: string | null;
  promoPriceDzd: number | null;
  promoStartsAt: string | null;
  promoEndsAt: string | null;
  promoActive: boolean;
  effectivePriceDzd: number;
  estimatedMarginDzd: number;
  estimatedMarginPercent: number;
  /** Estimated operational cost per billing period (DZD). */
  operationalCostDzd: number;
  /** Estimated payment processing fee per order (DZD). */
  paymentProcessingFeeDzd: number;
  /** Net profit after all costs (DZD). */
  estimatedNetProfitDzd: number;
  /** Net margin percentage after all costs. */
  estimatedNetMarginPercent: number;
  archived: boolean;
  archivedAt: string | null;
  badge?: Record<'en' | 'fr', string>;
  audience?: Record<'en' | 'fr', string>;
  comparisonNote?: Record<'en' | 'fr', string>;
  providerId?: number | string | null;
}

export interface CouponPromotion {
  id: string;
  code: string;
  discountType: string; // 'Percentage' | 'Fixed DZD'
  discountValue: number;
  validUntil: string;
  maxUses: number;
  usedCount: number;
  productScope: string;
  groupScope: string;
  minOrderDzd: number;
  active: boolean;
}

export interface HostingProvider {
  id: string;
  numericId?: number;
  name: string;
  type: string; // 'Web Hosting Panel' | 'KVM / Cloud' | 'Domain Registrar' | 'DNS'
  location: string;
  website: string;
  endpoint: string;
  authMethod: string;
  maskedSecret: string;
  connectionStatus: string; // 'Online' | 'Warning' | 'Offline'
  apiStatus: string; // 'Healthy' | 'Degraded'
  activeServices: number;
  maxAccounts?: number | null;
  maxStorageGb?: number | null;
  allocatedStorageGb?: number;
  acceptingOrders?: boolean;
  nameservers?: string[] | null;
  lastSync: string | null;
  providerKind?: string | null;
  defaultServer?: string | null;
  defaultPackage?: string | null;
  maintenanceMode?: boolean;
  capabilities?: Record<string, boolean>;
}

export interface AdminPackageChange {
  id: string;
  providerId: number;
  packageName: string;
  changeType: string; // 'CREATED' | 'UPDATED' | 'UNCHANGED'
  diskMb: number;
  bandwidthMb: number;
  maxWebsites: number;
  maxEmail: number;
  maxDatabases: number;
  maxFtp: number;
  previousValues: Record<string, unknown> | null;
  changedAt: string;
  changedBy: number | null;
  operationId: string | null;
}

export interface AdminHostingService {
  id: string;
  internalServiceId: string | null;
  subscriptionId: number;
  name: string;
  serviceType: string;
  status: string;
  providerId: number | null;
  providerName: string;
  providerRef: string | null;
  username: string;
  packageName: string;
  serverName: string;
  ipAddress: string;
  createdAt: string;
}

export interface AdminProviderOperation {
  id: string;
  providerId: number | null;
  providerName: string;
  internalServiceId: string | null;
  providerAccountRef: string | null;
  providerKind: string;
  operation: string;
  status: string;
  attempts: number;
  actorType: string | null;
  actorId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  requestSummary: Record<string, unknown>;
  responseSummary: Record<string, unknown>;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
}

export interface ProviderServer {
  id: string;
  name: string;
  providerId: string;
  providerName: string;
  location: string;
  ipAddress: string;
  serverType: string; // 'Shared Web' | 'KVM Hypervisor' | 'Mail / DNS'
  activeServices: number;
  maxAccounts?: number | null;
  maxStorageGb?: number | null;
  allocatedStorageGb?: number;
  cpuPercent: number | null;
  ramPercent: number | null;
  storagePercent: number | null;
  acceptingOrders: boolean;
  status: string; // 'Online' | 'Warning' | 'Offline' | 'Maintenance'
  lastCheck: string | null;
}

export interface ProvisioningJob {
  id: string;
  customerName: string;
  orderId: string;
  serviceName: string;
  providerName: string;
  operation: string; // 'create_account' | 'provision_vps' | 'issue_ssl' | 'register_domain'
  status: string; // 'Queued' | 'Processing' | 'Completed' | 'Failed' | 'Retrying' | 'Cancelled'
  attempts: number;
  createdAt: string;
  errorMessage: string | null;
  providerResponse: string | null;
}

export interface AdminDnsZone {
  id: string;
  domain: string;
  provider: string; // 'PowerDNS' | 'Cloudflare'
  recordsCount: number;
  dnssecStatus: string; // 'Enabled' | 'Disabled'
  zoneStatus: string; // 'Active' | 'Syncing'
  lastSync: string | null;
}

export interface AdminTicket {
  id: string;
  ticketNumber: string;
  customerId: string;
  customerName: string;
  subject: string;
  department: string; // 'Technical Support' | 'Billing' | 'Domains' | 'VPS' | 'Sales'
  assignedStaff: string;
  priority: string; // 'Low' | 'Normal' | 'High' | 'Urgent'
  status: string; // 'Open' | 'Pending' | 'Answered' | 'Closed'
  relatedService: string;
  lastUpdate: string;
  messages: {
    id: string;
    author: string;
    kind: string; // 'customer' | 'staff' | 'internal_note'
    body: string;
    createdAt: string;
  }[];
}

export interface SupportDepartment {
  id: string;
  name: string;
  recipientEmail: string;
  targetResponseMins: number;
  assignedStaffCount: number;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  category: string;
  published: boolean;
  updatedAt: string;
  summary: string;
}

export interface AutomatedTask {
  id: string;
  name: string;
  frequency: string;
  lastExecution: string;
  nextExecution: string;
  enabled: boolean;
  status: string; // 'Active' | 'Failed' | 'Processing'
}

export interface NotificationTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
  variables: string[];
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  mfaEnabled: boolean;
  mfaConfigured?: boolean;
  lastLogin: string;
  status: string; // 'Active' | 'Suspended'
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  staffId?: number;
  staffName: string;
  action: string;
  resource: string;
  ipAddress: string;
  result: string; // 'Success' | 'Denied' | 'Failed'
  details?: Record<string, unknown>;
  prevHash?: string;
  hash?: string;
}

export interface IntegrationItem {
  id: string;
  name: string;
  category: string;
  status: string; // 'Connected' | 'Configured' | 'Disconnected'
  lastSync: string | null;
}

export interface SystemSettings {
  companyName: string;
  websiteUrl: string;
  supportEmail: string;
  businessAddress: string;
  defaultLanguage: string; // 'EN' | 'FR'
  currency: string; // 'DZD'
  dateFormat: string;
  timeZone: string;
  invoicePrefix: string;
  gracePeriodDays: number;
  requireAdminMfa: boolean;
  sessionTimeoutHours: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  backupSchedule: string;
  backupRetentionDays: number;
}

export interface AdminCreditNote {
  id: string;
  creditNoteNumber: string;
  invoiceId: string;
  userId: string;
  amountDzd: number;
  currency: string;
  reason: string;
  status: 'Draft' | 'Issued' | 'Applied' | 'Cancelled';
  issuedAt: string | null;
  appliedAt: string | null;
}

export interface AdminEmailLogItem {
  id: string;
  toEmail: string;
  subject: string;
  status: string;
  provider: string;
  errorMessage: string | null;
  sentAt: string | null;
  createdAt: string;
}

export interface AdminSnapshot {
  currentAdmin: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    roleLabel: string;
    mfaEnabled?: boolean;
    mfaConfigured?: boolean;
  };
  customers: AdminCustomer[];
  groups: CustomerGroup[];
  services: AdminService[];
  domains: AdminDomain[];
  vps: AdminVps[];
  emails: AdminEmailService[];
  sslCerts: AdminSslCert[];
  backups: AdminBackup[];
  orders: AdminOrder[];
  invoices: AdminInvoice[];
  creditNotes: AdminCreditNote[];
  verifications: PaymentVerificationItem[];
  transactions: AdminTransaction[];
  refunds: RefundRequest[];
  products: AdminProduct[];
  coupons: CouponPromotion[];
  providers: HostingProvider[];
  packageChanges: AdminPackageChange[];
  hostingServices: AdminHostingService[];
  providerOperations: AdminProviderOperation[];
  servers: ProviderServer[];
  provisioningJobs: ProvisioningJob[];
  dnsZones: AdminDnsZone[];
  tickets: AdminTicket[];
  departments: SupportDepartment[];
  articles: KnowledgeArticle[];
  tasks: AutomatedTask[];
  templates: NotificationTemplate[];
  staff: StaffMember[];
  auditLogs: AuditLogEntry[];
  integrations: IntegrationItem[];
  settings: SystemSettings;
  emailLogs?: AdminEmailLogItem[];
  revenueSeries?: Record<
    '7d' | '30d' | '90d' | '12m',
    { label: string; amountDzd: number }[]
  >;
}
