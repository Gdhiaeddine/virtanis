import crypto from 'node:crypto';
import { canPerformAdminAction as sharedCanPerformAdminAction } from '@virtanis/shared/rbac';
import type { UserRole } from '../auth/session.js';
import type { AdminSnapshot, AuditLogEntry } from './admin.types.js';
import { computeAuditHash } from './audit-hash.js';

// Re-export the shared RBAC function for backend use
export const canPerformAdminAction = sharedCanPerformAdminAction;

/**
 * High-impact admin mutations that require a fresh TOTP step-up challenge.
 * These can move money, suspend customer services, alter infrastructure,
 * change global settings, or grant staff access.
 */
export const SENSITIVE_ADMIN_ACTIONS: ReadonlySet<string> = new Set([
  'payment.approve',
  'payment.reject',
  'refund.process',
  'invoice.create',
  'invoice.markPaid',
  'order.create',
  'order.retryProvision',
  'customer.toggleStatus',
  'service.toggleStatus',
  'email.toggleStatus',
  'domain.toggleLock',
  'domain.renew',
  'domain.transfer_in',
  'domain.transfer_out',
  'vps.power',
  'backup.restore',
  'server.toggleMaintenance',
  'job.retry',
  'task.runNow',
  'staff.create',
  'settings.save',
  // Phase 4 provider / hosting mutations
  'provider.configure',
  'provider.package.create',
  'provider.package.update',
  'provider.package.sync',
  'ssl.renew',
  'order.reconcile',
  'refund.create',
  // Phase 10 provisioning job management
  'job.cancel',
  'provisioning.reconcile',
  // Phase 8 domain expiration
  'domain.expiration_sweep',
  'domain.expiration_notices',
  // Phase 8-G nameserver management
  'nameserver.configure',
  'nameserver.verify',
]);

/**
 * Mutating hosting actions require a fresh step-up proof. Read-only
 * inspection actions (lists, status, usage sync) stay available without an
 * extra TOTP prompt, while provider.test remains non-sensitive by contract.
 */
const SENSITIVE_ADMIN_PREFIXES = ['hosting.'] as const;
const NON_SENSITIVE_HOSTING_READS: ReadonlySet<string> = new Set([
  'hosting.inspect',
  'hosting.syncUsage',
  'hosting.sslInspect',
  'hosting.sslVerify',
  'hosting.dnsList',
  'hosting.emailList',
  'hosting.databaseList',
  'hosting.databaseInfo',
  'hosting.domainList',
  'hosting.ftpList',
  'hosting.backupsList',
  'hosting.restoreStatus',
  'hosting.restoreHistory',
]);

export function requiresMfaForAction(action: string): boolean {
  if (SENSITIVE_ADMIN_ACTIONS.has(action)) return true;
  if (NON_SENSITIVE_HOSTING_READS.has(action)) return false;
  return SENSITIVE_ADMIN_PREFIXES.some((prefix) => action.startsWith(prefix));
}

/**
 * Appends a new audit entry to the snapshot's audit log.
 * The entry includes a tamper-evident hash chain (prevHash + hash).
 * No truncation - full immutable history is maintained.
 */
export function appendAudit(
  snap: AdminSnapshot,
  staffId: number | undefined,
  staffName: string,
  action: string,
  resource: string,
  ipAddress: string,
  result: AuditLogEntry['result'] = 'Success',
  details?: Record<string, unknown>,
): AuditLogEntry[] {
  // Get previous hash from the latest entry in the snapshot (or GENESIS)
  const prevHash = snap.auditLogs.length > 0 ? snap.auditLogs[0].hash ?? 'GENESIS' : 'GENESIS';

  const entry: AuditLogEntry = {
    id: `LOG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    timestamp: new Date().toISOString(),
    staffId,
    staffName,
    action,
    resource,
    ipAddress,
    result,
    details,
    prevHash,
    hash: computeAuditHash({
      id: `LOG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      timestamp: new Date().toISOString(),
      staffId,
      staffName,
      action,
      resource,
      ipAddress,
      result,
      details,
    }, prevHash),
  };
  return [entry, ...snap.auditLogs];
}
