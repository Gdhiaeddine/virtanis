/**
 * Shared RBAC (Role-Based Access Control) logic for Virtanis admin panel.
 * Used by both frontend and backend to ensure consistent permission checks.
 */

export type UserRole =
  | 'customer'
  | 'super_admin'
  | 'admin'
  | 'tech_support'
  | 'billing'
  | 'support_agent';

/**
 * Checks if a role has admin (staff) privileges.
 */
export function isAdminRole(role?: UserRole): boolean {
  return Boolean(role && role !== 'customer');
}

/**
 * Checks if a role can perform a specific admin action.
 * Action prefixes are matched against role permissions.
 */
export function canPerformAdminAction(
  role: UserRole | undefined,
  action: string,
): boolean {
  if (!role || role === 'customer') return false;

  // super_admin and admin have full access
  if (role === 'super_admin' || role === 'admin') return true;

  // billing: payments, invoices, refunds, orders
  if (role === 'billing') {
    return (
      action.startsWith('payment.') ||
      action.startsWith('invoice.') ||
      action.startsWith('refund.') ||
      action.startsWith('order.')
    );
  }

  // tech_support: services, domains, vps, tickets, jobs, servers, backups, ssl
  if (role === 'tech_support') {
    return (
      action.startsWith('service.') ||
      action.startsWith('domain.') ||
      action.startsWith('vps.') ||
      action.startsWith('ticket.') ||
      action.startsWith('job.') ||
      action.startsWith('server.') ||
      action.startsWith('backup.') ||
      action.startsWith('ssl.') ||
      action.startsWith('hosting.')
    );
  }

  // support_agent: tickets, knowledge base
  if (role === 'support_agent') {
    return action.startsWith('ticket.') || action.startsWith('kb.');
  }

  return false;
}

/**
 * Role hierarchy for display purposes.
 */
export const ROLE_HIERARCHY: Record<UserRole, number> = {
  customer: 0,
  support_agent: 1,
  billing: 2,
  tech_support: 3,
  admin: 4,
  super_admin: 5,
};

/**
 * Human-readable role labels.
 */
export const ROLE_LABELS: Record<UserRole, string> = {
  customer: 'Customer',
  super_admin: 'Super Administrator',
  admin: 'Administrator',
  tech_support: 'Technical Support',
  billing: 'Billing Staff',
  support_agent: 'Support Agent',
};

/**
 * All staff roles (excludes customer).
 */
export const STAFF_ROLES: UserRole[] = [
  'super_admin',
  'admin',
  'tech_support',
  'billing',
  'support_agent',
];

/**
 * Checks if role A is higher or equal to role B in hierarchy.
 */
export function roleAtLeast(roleA: UserRole, roleB: UserRole): boolean {
  return ROLE_HIERARCHY[roleA] >= ROLE_HIERARCHY[roleB];
}