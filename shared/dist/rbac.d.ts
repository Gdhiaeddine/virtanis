/**
 * Shared RBAC (Role-Based Access Control) logic for Virtanis admin panel.
 * Used by both frontend and backend to ensure consistent permission checks.
 */
export type UserRole = 'customer' | 'super_admin' | 'admin' | 'tech_support' | 'billing' | 'support_agent';
/**
 * Checks if a role has admin (staff) privileges.
 */
export declare function isAdminRole(role?: UserRole): boolean;
/**
 * Checks if a role can perform a specific admin action.
 * Action prefixes are matched against role permissions.
 */
export declare function canPerformAdminAction(role: UserRole | undefined, action: string): boolean;
/**
 * Role hierarchy for display purposes.
 */
export declare const ROLE_HIERARCHY: Record<UserRole, number>;
/**
 * Human-readable role labels.
 */
export declare const ROLE_LABELS: Record<UserRole, string>;
/**
 * All staff roles (excludes customer).
 */
export declare const STAFF_ROLES: UserRole[];
/**
 * Checks if role A is higher or equal to role B in hierarchy.
 */
export declare function roleAtLeast(roleA: UserRole, roleB: UserRole): boolean;
//# sourceMappingURL=rbac.d.ts.map