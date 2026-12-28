"use client";

import React, { useState } from "react";
import { Plus } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import { AdminBadge, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../_components/ui";
import type { StaffMember } from "@/lib/admin-types";
import type { UserRole } from "@/lib/auth";

const ROLE_LABELS: Record<Exclude<UserRole, "customer">, string> = {
  super_admin: "Super Administrator",
  admin: "Administrator",
  tech_support: "Technical Support",
  billing: "Billing Staff",
  support_agent: "Support Agent",
};

export default function AdminStaffPage() {
  const { data, loading, runAction } = useAdmin();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Exclude<UserRole, "customer">>("tech_support");

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Staff & Permissions" subtitle="Role-based access control (RBAC) for Virtanis administrators and support staff." />

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await runAction({
            action: "staff.create",
            name,
            email,
            role,
            roleLabel: ROLE_LABELS[role],
          });
          if (ok) {
            setName("");
            setEmail("");
          }
        }}
        className="rounded-lg border border-[#EAEAEA] bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-[11px] font-medium text-[#666666] mb-1">Full Name</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#666666] mb-1">Staff Email</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#666666] mb-1">Role</label>
          <select value={role} onChange={(e) => setRole(e.target.value as typeof role)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs bg-white">
            {Object.entries(ROLE_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>{lbl}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="h-8 px-4 rounded bg-[#111111] text-white text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> Add Staff
        </button>
      </form>

      <AdminDataTable<StaffMember>
        rows={data.staff}
        rowKey={(s) => s.id}
        columns={[
          { key: "name", header: "Staff Member", render: (s) => <span className="font-medium">{s.name}</span> },
          { key: "email", header: "Email", render: (s) => <span className="text-[#666666]">{s.email}</span> },
          {
            key: "roleLabel",
            header: "Role",
            render: (s) => (
              <select
                value={s.role}
                onChange={(e) => {
                  const nextRole = e.target.value as Exclude<UserRole, "customer">;
                  void runAction({
                    action: "staff.updateRole",
                    staffId: s.id,
                    role: nextRole,
                    roleLabel: ROLE_LABELS[nextRole],
                  });
                }}
                className="h-7 px-2 rounded border border-[#EAEAEA] text-xs bg-white"
              >
                {Object.entries(ROLE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            ),
          },
          { key: "mfaEnabled", header: "MFA", render: (s) => <AdminBadge status={s.mfaEnabled ? "Active" : "Warning"} /> },
          { key: "lastLogin", header: "Last Login", render: (s) => <span className="text-[#666666]">{s.lastLogin ? s.lastLogin.slice(0, 16).replace("T", " ") : "Never"}</span> },
          { key: "status", header: "Status", render: (s) => <AdminBadge status={s.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (s) => (
              <button
                type="button"
                onClick={() =>
                  runAction({
                    action: "staff.toggleStatus",
                    staffId: s.id,
                    status: s.status === "Active" ? "Suspended" : "Active",
                  })
                }
                className={`text-xs hover:underline cursor-pointer ${
                  s.status === "Active" ? "text-[#dc2626]" : "text-emerald-700"
                }`}
              >
                {s.status === "Active" ? "Disable" : "Enable"}
              </button>
            ),
          },
        ]}
      />
    </div>
  );
}
