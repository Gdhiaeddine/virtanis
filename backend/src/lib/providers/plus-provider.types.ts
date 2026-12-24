import { providerError } from './provider-errors.js';

export type SsoTarget = 'panel' | 'webmail' | 'phpmyadmin';

export interface ProviderCapabilities {
  whm: boolean;
  uapi: boolean;
  sso: boolean;
  dns: boolean;
  usage: boolean;
  ssl: boolean;
  jetbackup: boolean;
  jetbackupResellerVerified: boolean;
  backupRestore: boolean;
  backupDownload: boolean;
}

export function normalizeProviderCapabilities(value: unknown): ProviderCapabilities {
  const raw =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const jetbackup = raw.jetbackup === true;
  const verified = raw.jetbackupResellerVerified === true;
  const backupEnabled = jetbackup && verified;
  return {
    whm: raw.whm !== false,
    uapi: raw.uapi !== false,
    sso: raw.sso !== false,
    dns: raw.dns !== false,
    usage: raw.usage !== false,
    ssl: raw.ssl !== false,
    jetbackup,
    jetbackupResellerVerified: verified,
    // Never advertise customer restores until both the feature is enabled and
    // reseller permissions have been explicitly verified.
    backupRestore: backupEnabled && raw.backupRestore === true,
    backupDownload: backupEnabled && raw.backupDownload === true,
  };
}

export interface WhmAccount {
  username: string;
  domain: string;
  email: string;
  plan: string;
  packageName: string;
  status: 'Active' | 'Suspended' | 'Pending';
  suspended: boolean;
  ipAddress: string;
  serverName: string;
  diskUsedGb: number | null;
  diskLimitGb: number | null;
  raw?: Record<string, unknown>;
}

export interface WhmZoneRecord {
  line: number | null;
  name: string;
  type: string;
  value: string;
  ttl: number | null;
  priority?: number | null;
  raw?: Record<string, unknown>;
}

export interface UsageMetric {
  metric: string;
  label: string;
  value: number | null;
  unit: string;
  available: boolean;
  reason?: string;
  source?: string;
}

export interface UsageSnapshot {
  metrics: UsageMetric[];
  source: string;
  fetchedAt: string;
  errors?: string[];
}

export interface SslCertificateInfo {
  installed: boolean;
  domain: string;
  issuer: string | null;
  type: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  status: 'Active' | 'Pending' | 'Expiring Soon' | 'Expired' | 'Error';
  autoRenew: boolean;
  autoSslEnabled: boolean | null;
  raw?: Record<string, unknown>;
}

export interface JetBackupRecord {
  id: string;
  accountRef: string;
  backupType: string;
  createdAt: string;
  sizeGb: number;
  status: string;
  downloadSupported: boolean;
  contents: string[];
}

export interface HostingDomainInfo {
  domain: string;
  type: 'Primary' | 'Addon' | 'Subdomain' | 'Parked';
  documentRoot: string | null;
  subdomain?: string | null;
  rootDomain?: string | null;
  domainKey?: string | null;
  raw?: Record<string, unknown>;
}

export interface MailboxDiskInfo {
  email: string;
  localPart: string;
  domain: string;
  quotaMb: number | null;
  usedMb: number | null;
  suspended: boolean;
  raw?: Record<string, unknown>;
}

export interface FtpAccountInfo {
  user: string;
  homedir: string | null;
  quotaMb: number | null;
  usedMb: number | null;
  suspended: boolean;
  raw?: Record<string, unknown>;
}

export interface DatabaseInfo {
  found: boolean;
  database: Record<string, unknown> | null;
  users: Record<string, unknown>[];
}

export interface RestoreStatusInfo {
  jobId: string;
  status: 'pending' | 'processing' | 'completed' | 'partially_completed' | 'failed' | 'aborted' | 'unknown';
  progress: number | null;
  raw?: Record<string, unknown>;
}

export interface ProviderPackage {
  name: string;
  diskMb: number | null;
  bandwidthMb: number | null;
  maxWebsites: number | null;
  maxEmail: number | null;
  maxDatabases: number | null;
  maxFtp: number | null;
}

export interface PackageQuotaRequirement {
  diskGb: number;
  /** Required monthly bandwidth in GB; checked when the provider reports a finite limit. */
  bandwidthGb?: number;
  /** Required website limit; checked when the provider reports a finite limit. */
  websites?: number;
  mailboxes: number;
  databases: number;
  /** Required FTP accounts; checked when the provider reports a finite limit. */
  ftpAccounts?: number;
}

export function verifyProviderPackageQuotas(
  packages: ProviderPackage[],
  packageName: string,
  requirement: PackageQuotaRequirement,
): ProviderPackage {
  const wanted = packageName.trim();
  const match = packages.find(
    (pkg) => pkg.name.trim().toLowerCase() === wanted.toLowerCase(),
  );
  if (!match) {
    throw providerError(
      'VALIDATION',
      `Provider package "${wanted}" was not found. Synchronize Virtanis packages with the provider before provisioning.`,
      { details: { packageName: wanted, available: packages.map((pkg) => pkg.name) } },
    );
  }
  const required = {
    diskMb: Math.round(requirement.diskGb * 1024),
    bandwidthMb:
      requirement.bandwidthGb === undefined
        ? undefined
        : Math.round(requirement.bandwidthGb * 1024),
    maxWebsites:
      requirement.websites === undefined
        ? undefined
        : requirement.websites,
    maxEmail: requirement.mailboxes,
    maxDatabases: requirement.databases,
    maxFtp: requirement.ftpAccounts,
  };
  // WHM reports unlimited package limits as 0, null or "unlimited" (which the
  // adapter normalizes to null). Only a finite, positive limit can be smaller
  // than the Virtanis plan requirement.
  const insufficient = (actual: number | null, expected: number) =>
    actual !== null && actual > 0 && actual < expected;
  const problems: string[] = [];
  if (insufficient(match.diskMb, required.diskMb)) {
    problems.push(`disk ${match.diskMb}MB < required ${required.diskMb}MB`);
  }
  if (
    required.bandwidthMb !== undefined &&
    insufficient(match.bandwidthMb, required.bandwidthMb)
  ) {
    problems.push(
      `bandwidth ${match.bandwidthMb}MB < required ${required.bandwidthMb}MB`,
    );
  }
  if (insufficient(match.maxEmail, required.maxEmail)) {
    problems.push(`mailboxes ${match.maxEmail} < required ${required.maxEmail}`);
  }
  if (insufficient(match.maxDatabases, required.maxDatabases)) {
    problems.push(`databases ${match.maxDatabases} < required ${required.maxDatabases}`);
  }
  if (
    required.maxWebsites !== undefined &&
    insufficient(match.maxWebsites, required.maxWebsites)
  ) {
    problems.push(
      `websites ${match.maxWebsites} < required ${required.maxWebsites}`,
    );
  }
  if (
    required.maxFtp !== undefined &&
    insufficient(match.maxFtp, required.maxFtp)
  ) {
    problems.push(
      `FTP accounts ${match.maxFtp} < required ${required.maxFtp}`,
    );
  }
  if (problems.length > 0) {
    throw providerError(
      'VALIDATION',
      `Provider package "${match.name}" quotas are below the Virtanis plan: ${problems.join('; ')}.`,
      { details: { packageName: match.name, required, actual: match } },
    );
  }
  return match;
}

export interface NormalizedDnsRecordInput {
  name: string;
  type: string;
  value: string;
  ttl: number;
  priority?: number;
  line?: number;
}
