"use client";

import { useContext } from "react";
import { AdminContext } from "./AdminContext";
import { canPerformAdminAction } from "@virtanis/shared/rbac";

/**
 * Hook to check if the current admin user can perform a specific action.
 * Uses the shared RBAC logic from @virtanis/shared.
 */
export function usePermissions() {
  const context = useContext(AdminContext);
  if (!context) {
    throw new Error("usePermissions must be used within AdminProvider");
  }

  const currentRole = context.data?.currentAdmin?.role;

  return {
    can: (action: string): boolean => {
      if (!currentRole) return false;
      return canPerformAdminAction(currentRole, action);
    },
    role: currentRole,
    isLoading: context.loading,
  };
}

/**
 * Component that conditionally renders children based on permission.
 * Usage: <Can action="ticket.reply">...</Can>
 */
export function Can({ action, children, fallback = null }: {
  action: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const { can, isLoading } = usePermissions();

  if (isLoading) return null; // Or show skeleton
  if (!can(action)) return fallback;

  return children;
}