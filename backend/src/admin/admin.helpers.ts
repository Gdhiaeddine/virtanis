import crypto from 'node:crypto';
import { canPerformAdminAction as sharedCanPerformAdminAction } from '@virtanis/shared/rbac';
import type { UserRole } from '../auth/session.js';
import type { AdminSnapshot, AuditLogEntry } from './admin.types.js';

// Re-export the shared RBAC function for backend use
export const canPerformAdminAction = sharedCanPerformAdminAction;

export function appendAudit(
  snap: AdminSnapshot,
  staffName: string,
  action: string,
  resource: string,
  result: AuditLogEntry['result'] = 'Success',
): AuditLogEntry[] {
  const entry: AuditLogEntry = {
    id: `LOG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    timestamp: new Date().toISOString(),
    staffName,
    action,
    resource,
    ipAddress: '105.235.132.18',
    result,
  };
  return [entry, ...snap.auditLogs].slice(0, 100);
}
