import crypto from 'node:crypto';
import type { UserRole } from '../auth/session.js';
import type { AdminSnapshot, AuditLogEntry } from './admin.types.js';
export function canPerformAdminAction(
  role: UserRole | undefined,
  action: string,
): boolean {
  if (!role || role === 'customer') return false;
  if (role === 'super_admin' || role === 'admin') return true;

  if (role === 'billing') {
    return (
      action.startsWith('payment.') ||
      action.startsWith('invoice.') ||
      action.startsWith('refund.') ||
      action.startsWith('order.')
    );
  }
  if (role === 'tech_support') {
    return (
      action.startsWith('service.') ||
      action.startsWith('domain.') ||
      action.startsWith('vps.') ||
      action.startsWith('ticket.') ||
      action.startsWith('job.') ||
      action.startsWith('server.') ||
      action.startsWith('backup.') ||
      action.startsWith('ssl.')
    );
  }
  if (role === 'support_agent') {
    return action.startsWith('ticket.') || action.startsWith('kb.');
  }
  return false;
}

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
