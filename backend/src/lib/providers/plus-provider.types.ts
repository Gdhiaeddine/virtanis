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

export interface NormalizedDnsRecordInput {
  name: string;
  type: string;
  value: string;
  ttl: number;
  priority?: number;
  line?: number;
}
