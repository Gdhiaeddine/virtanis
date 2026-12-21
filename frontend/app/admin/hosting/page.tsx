"use client";

import React, { useState } from "react";
import Link from "next/link";
import { HardDrive, Plus, Server } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import {
  AdminBadge,
  AdminConfirmDialog,
  AdminDataTable,
  AdminLoadingState,
  AdminPageHeader,
  AdminStatCard,
} from "../_components/ui";
import type { AdminHostingService, AdminService } from "@/lib/admin-types";

export default function AdminHostingPage() {
  const { data, loading, runAction } = useAdmin();
  const [confirmSuspend, setConfirmSuspend] = useState<AdminService | null>(null);
  const [confirmTerminate, setConfirmTerminate] = useState<AdminHostingService | null>(null);

  const [domain, setDomain] = useState("");
  const [email, setEmail] = useState("");
  const [planId, setPlanId] = useState("v-start");
  const [packageName, setPackageName] = useState("");
  const [providerId, setProviderId] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const hosting = data.services.filter((s) => s.type === "Web Hosting");
  const providerAccounts = data.hostingServices ?? [];
  const totalAlloc = hosting.reduce((sum, h) => sum + (h.diskLimitGb ?? 0), 0);
  const plusProviders = data.providers.filter((p) => {
    const kind = (p.providerKind ?? "").toLowerCase();
    return kind === "plus_datacenter" || kind === "whm" || kind === "plus-datacenter";
  });

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Web Hosting Management"
        subtitle="Provision, inspect and manage Plus Datacenter WHM/cPanel accounts and shared hosting containers."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <AdminStatCard label="Provider Accounts" value={providerAccounts.length} icon={Server} />
        <AdminStatCard label="Active Accounts" value={providerAccounts.filter((h) => h.status === "Active").length || hosting.filter((h) => h.status === "Active").length} icon={Server} />
        <AdminStatCard label="Suspended Accounts" value={providerAccounts.filter((h) => h.status === "Suspended").length || hosting.filter((h) => h.status === "Suspended").length} icon={Server} />
        <AdminStatCard label="Allocated Storage" value={`${totalAlloc} GB`} icon={HardDrive} />
      </div>

      <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3">
        <h2 className="text-sm font-semibold">Provision Plus Datacenter Test Account</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await runAction({
              action: "hosting.provision",
              domain,
              email,
              planId,
              ...(packageName.trim() ? { packageName: packageName.trim() } : {}),
              ...(providerId ? { providerId } : {}),
              ...(username.trim() ? { username: username.trim() } : {}),
              ...(password.trim() ? { password: password.trim() } : {}),
            });
            if (ok) {
              setDomain("");
              setUsername("");
              setPassword("");
            }
          }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
        >
          <label className="space-y-1">
            <span className="text-[#666666]">Primary Domain</span>
            <input value={domain} onChange={(e) => setDomain(e.target.value)} required placeholder="test.example.dz" className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">Contact Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="owner@example.dz" className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">Plan</span>
            <select value={planId} onChange={(e) => setPlanId(e.target.value)} className="w-full h-9 px-3 rounded border border-[#EAEAEA] bg-white">
              <option value="v-student">V-Student</option>
              <option value="v-start">V-Start</option>
              <option value="v-business">V-Business</option>
              <option value="v-pro">V-Pro</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">WHM Package Override</span>
            <input value={packageName} onChange={(e) => setPackageName(e.target.value)} placeholder={planId.replace(/-/g, "_")} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">Provider</span>
            <select value={providerId} onChange={(e) => setProviderId(e.target.value)} className="w-full h-9 px-3 rounded border border-[#EAEAEA] bg-white">
              <option value="">Auto-select online Plus provider</option>
              {plusProviders.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({p.connectionStatus})</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">Username (optional)</span>
            <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="auto-generated" className="w-full h-9 px-3 rounded border border-[#EAEAEA] font-mono" />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-[#666666]">Initial Password (optional, min 10 chars)</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
          </label>
          <div className="flex items-end">
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 h-9 w-full rounded bg-[#111111] text-white font-medium cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Provision Account
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-x-auto">
        <div className="px-4 py-3 border-b border-[#EAEAEA] text-sm font-semibold flex items-center justify-between">
          <span>Provider-Managed Hosting Accounts</span>
          <button
            type="button"
            onClick={() => runAction({ action: "hosting.reconcile" })}
            className="text-xs font-medium hover:underline cursor-pointer"
            title="Recover interrupted provider operations and relink provider accounts missing a local service record"
          >
            Reconcile Provider Operations
          </button>
        </div>
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
              <th className="px-4 py-3">Service</th>
              <th className="px-4 py-3">Domain</th>
              <th className="px-4 py-3">Username</th>
              <th className="px-4 py-3">Package</th>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">Server</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {providerAccounts.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-xs text-[#666666]">
                  No provider-managed accounts yet. Provision a controlled test account above after configuring the Plus Datacenter provider.
                </td>
              </tr>
            )}
            {providerAccounts.map((h) => (
              <tr key={h.id}>
                <td className="px-4 py-3 font-mono text-xs">
                  <Link href={`/admin/hosting/${h.id}`} className="font-semibold hover:text-[#dc2626]">
                    {h.internalServiceId ?? h.id}
                  </Link>
                </td>
                <td className="px-4 py-3 font-mono text-xs">{h.name}</td>
                <td className="px-4 py-3 font-mono text-xs">{h.username || h.providerRef || "?"}</td>
                <td className="px-4 py-3 text-xs">{h.packageName || "?"}</td>
                <td className="px-4 py-3 text-xs text-[#666666]">{h.providerName || "?"}</td>
                <td className="px-4 py-3 text-xs text-[#666666]">{h.serverName || "?"}</td>
                <td className="px-4 py-3"><AdminBadge status={h.status} /></td>
                <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                  <button type="button" onClick={() => runAction({ action: "hosting.inspect", serviceId: h.id })} className="text-xs font-medium hover:underline cursor-pointer">
                    Inspect
                  </button>
                  {h.status === "Suspended" ? (
                    <button type="button" onClick={() => runAction({ action: "hosting.unsuspend", serviceId: h.id })} className="text-xs font-medium hover:underline cursor-pointer">
                      Unsuspend
                    </button>
                  ) : (
                    <button type="button" onClick={() => runAction({ action: "hosting.suspend", serviceId: h.id })} className="text-xs font-medium hover:underline cursor-pointer">
                      Suspend
                    </button>
                  )}
                  <button type="button" onClick={() => setConfirmTerminate(h)} className="text-xs font-medium text-[#dc2626] hover:underline cursor-pointer">
                    Terminate
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AdminDataTable<AdminService>
        rows={hosting}
        rowKey={(h) => h.id}
        searchPlaceholder="Search hosting accounts..."
        searchFilter={(h, q) => h.domainOrHost.toLowerCase().includes(q) || h.customerName.toLowerCase().includes(q)}
        filterOptions={["Active", "Suspended", "Pending"]}
        filterFn={(h, v) => h.status === v}
        exportFileName="virtanis-web-hosting"
        columns={[
          {
            key: "id",
            header: "Service ID",
            render: (h) => (
              <Link href={`/admin/hosting/${h.id}`} className="font-mono font-semibold hover:text-[#dc2626]">
                {h.id}
              </Link>
            ),
          },
          { key: "customerName", header: "Customer", render: (h) => <span>{h.customerName}</span> },
          { key: "domainOrHost", header: "Domain", render: (h) => <span className="font-mono">{h.domainOrHost}</span> },
          { key: "name", header: "Package", render: (h) => <span>{h.name}</span> },
          { key: "serverName", header: "Server", render: (h) => <span className="text-[#666666]">{h.serverName}</span> },
          {
            key: "disk",
            header: "Disk Usage",
            render: (h) => (
              <span>
                {h.diskUsedGb ?? 0} / {h.diskLimitGb ?? 0} GB {h.softQuota ? "(Soft)" : "(Hard)"}
              </span>
            ),
          },
          { key: "status", header: "Status", render: (h) => <AdminBadge status={h.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (h) => (
              <div className="inline-flex items-center gap-2">
                <Link href={`/admin/hosting/${h.id}`} className="text-xs font-medium hover:underline">Manage</Link>
                <button
                  type="button"
                  onClick={() => {
                    if (h.status === "Active") {
                      setConfirmSuspend(h);
                    } else {
                      void runAction({
                        action: "service.toggleStatus",
                        serviceId: h.id,
                        status: "Active",
                      });
                    }
                  }}
                  className="text-xs text-[#dc2626] hover:underline cursor-pointer"
                >
                  {h.status === "Active" ? "Suspend" : "Unsuspend"}
                </button>
              </div>
            ),
          },
        ]}
      />

      <AdminConfirmDialog
        open={Boolean(confirmSuspend)}
        title={`Suspend ${confirmSuspend?.name ?? "Service"}?`}
        description={`Suspending ${confirmSuspend?.id ?? ""} will halt traffic on ${confirmSuspend?.domainOrHost ?? ""} for ${confirmSuspend?.customerName ?? "the customer"} via the provider API.`}
        confirmLabel="Suspend Service"
        destructive
        onCancel={() => setConfirmSuspend(null)}
        onConfirm={async () => {
          const target = confirmSuspend;
          setConfirmSuspend(null);
          if (!target) return;
          await runAction({
            action: "service.toggleStatus",
            serviceId: target.id,
            status: "Suspended",
          });
        }}
      />

      <AdminConfirmDialog
        open={Boolean(confirmTerminate)}
        title={`Terminate ${confirmTerminate?.name ?? "account"}?`}
        description={`This permanently removes ${confirmTerminate?.username || confirmTerminate?.providerRef || "the account"} at the provider. This cannot be undone.`}
        confirmLabel="Terminate Account"
        destructive
        onCancel={() => setConfirmTerminate(null)}
        onConfirm={async () => {
          const target = confirmTerminate;
          setConfirmTerminate(null);
          if (!target) return;
          await runAction({
            action: "hosting.terminate",
            serviceId: target.id,
            confirm: target.username || target.providerRef || target.name || "TERMINATE",
          });
        }}
      />
    </div>
  );
}
