"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminSecuritySettingsPage() {
  const { data, loading } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5 max-w-3xl">
      <AdminPageHeader title="Admin Security Settings" subtitle="Privileged access controls, MFA enforcement, and secret masking policies." />
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between py-2 border-b border-[#EAEAEA]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <div>
              <p className="font-semibold text-[#111111]">Staff MFA Enforcement</p>
              <p className="text-[#666666]">Required for Super Admin, Admin, Billing, and Tech Support.</p>
            </div>
          </div>
          <AdminBadge status="Active" />
        </div>
        <div className="flex items-center justify-between py-2 border-b border-[#EAEAEA]">
          <div>
            <p className="font-semibold text-[#111111]">Provider API Secret Masking</p>
            <p className="text-[#666666]">All HestiaCP, Proxmox, Chargily, and Registrar tokens are masked in UI and server-only.</p>
          </div>
          <AdminBadge status="Active" />
        </div>
        <div className="flex items-center justify-between py-2">
          <div>
            <p className="font-semibold text-[#111111]">Backend RBAC Enforcement</p>
            <p className="text-[#666666]">Every /api/admin/action mutation checks session role and logs denials.</p>
          </div>
          <AdminBadge status="Active" />
        </div>
      </div>
    </div>
  );
}
