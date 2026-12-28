"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Plus, UserCheck, UserPlus, Users, UserX } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import {
  AdminBadge,
  AdminConfirmDialog,
  AdminDataTable,
  AdminLoadingState,
  AdminPageHeader,
  AdminStatCard,
} from "../_components/ui";
import type { AdminCustomer } from "@/lib/admin-types";

export default function AdminCustomersPage() {
  const { data, loading, runAction } = useAdmin();
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [groupId, setGroupId] = useState("grp_regular");
  const [confirmSuspend, setConfirmSuspend] = useState<AdminCustomer | null>(null);

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Customers"
        subtitle="Manage customer accounts, subscriptions, and activity."
        actions={
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#ef4444]" /> Add Customer
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <AdminStatCard label="Total Customers" value={data.customers.length} icon={Users} />
        <AdminStatCard label="Active Customers" value={data.customers.filter((c) => c.status === "Active").length} icon={UserCheck} />
        <AdminStatCard
          label="New This Month"
          value={
            data.customers.filter((c) =>
              c.registeredAt.startsWith(new Date().toISOString().slice(0, 7))
            ).length
          }
          icon={UserPlus}
        />
        <AdminStatCard label="Suspended Accounts" value={data.customers.filter((c) => c.status === "Suspended").length} icon={UserX} />
      </div>

      {showAdd && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await runAction({
              action: "customer.create",
              name,
              email,
              phone,
              company,
              groupId,
            });
            if (ok) {
              setName("");
              setEmail("");
              setPhone("");
              setCompany("");
              setShowAdd(false);
            }
          }}
          className="rounded-lg border border-[#EAEAEA] bg-white p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Full Name</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Phone</label>
            <input required value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Company</label>
            <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Optional" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Group</label>
            <select value={groupId} onChange={(e) => setGroupId(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs bg-white">
              {data.groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="h-8 px-4 rounded bg-[#111111] text-white text-xs font-medium cursor-pointer">
            Create Customer
          </button>
        </form>
      )}

      <AdminDataTable<AdminCustomer>
        rows={data.customers}
        rowKey={(c) => c.id}
        searchPlaceholder="Search customers by ID, name, email, or group..."
        searchFilter={(c, q) =>
          c.id.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.groupName.toLowerCase().includes(q)
        }
        filterOptions={["Active", "Inactive", "Suspended", "Unverified"]}
        filterFn={(c, v) => c.status === v}
        exportFileName="virtanis-customers"
        columns={[
          { key: "id", header: "Customer ID", sortValue: (c) => c.id, render: (c) => <span className="font-mono font-medium">{c.id}</span> },
          {
            key: "name",
            header: "Customer Name",
            sortValue: (c) => c.name,
            render: (c) => (
              <Link href={`/admin/customers/${c.id}`} className="font-semibold text-[#111111] hover:text-[#dc2626]">
                {c.name}
              </Link>
            ),
          },
          { key: "email", header: "Email", sortValue: (c) => c.email, render: (c) => <span className="text-[#666666]">{c.email}</span> },
          { key: "phone", header: "Phone", render: (c) => <span>{c.phone}</span> },
          { key: "registeredAt", header: "Registered", sortValue: (c) => c.registeredAt, render: (c) => <span>{c.registeredAt}</span> },
          { key: "activeServices", header: "Services", sortValue: (c) => c.activeServices, render: (c) => <span>{c.activeServices}</span> },
          { key: "totalSpendingDzd", header: "Total Spending", sortValue: (c) => c.totalSpendingDzd, render: (c) => <span className="font-medium">{c.totalSpendingDzd.toLocaleString("en-US")} DA</span> },
          { key: "status", header: "Status", render: (c) => <AdminBadge status={c.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (c) => (
              <div className="inline-flex items-center gap-2">
                <Link href={`/admin/customers/${c.id}`} className="text-xs font-medium text-[#111111] hover:underline">
                  Profile
                </Link>
                {c.status === "Active" ? (
                  <button type="button" onClick={() => setConfirmSuspend(c)} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                    Suspend
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => runAction({ action: "customer.toggleStatus", customerId: c.id, status: "Active" })}
                    className="text-xs text-emerald-700 hover:underline cursor-pointer"
                  >
                    Reactivate
                  </button>
                )}
              </div>
            ),
          },
        ]}
      />

      <AdminConfirmDialog
        open={Boolean(confirmSuspend)}
        title={`Suspend ${confirmSuspend?.name ?? "Customer"}?`}
        description="Suspending this customer blocks portal actions and flags active services."
        confirmLabel="Suspend Account"
        destructive
        onCancel={() => setConfirmSuspend(null)}
        onConfirm={async () => {
          const target = confirmSuspend;
          setConfirmSuspend(null);
          if (!target) return;
          await runAction({ action: "customer.toggleStatus", customerId: target.id, status: "Suspended" });
        }}
      />
    </div>
  );
}
