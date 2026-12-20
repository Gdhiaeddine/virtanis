"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import {
  AdminBadge,
  AdminConfirmDialog,
  AdminLoadingState,
  AdminPageHeader,
} from "../../_components/ui";

export default function AdminHostingDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, runAction } = useAdmin();
  const [tab, setTab] = useState<"overview" | "resources" | "provider" | "billing">("overview");
  const [confirmTerminate, setConfirmTerminate] = useState(false);
  const [newPackage, setNewPackage] = useState("");
  const [newPassword, setNewPassword] = useState("");

  if (loading) return <AdminLoadingState />;
  const providerSvc = data?.hostingServices?.find(
    (s) => s.id === params.id || s.internalServiceId === params.id
  );
  const legacySvc = data?.services.find((s) => s.id === params.id);

  if (!data || (!providerSvc && !legacySvc)) {
    return (
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center">
        <p className="text-sm text-[#666666]">Hosting account not found.</p>
      </div>
    );
  }

  if (providerSvc) {
    const serviceId = providerSvc.id;
    const suspended = providerSvc.status === "Suspended";
    const terminated = providerSvc.status === "Expired";
    const operations = (data.providerOperations ?? []).filter(
      (op) => op.internalServiceId === (providerSvc.internalServiceId ?? providerSvc.id) || op.providerAccountRef === providerSvc.username
    );

    return (
      <div className="space-y-5">
        <Link href="/admin/hosting" className="inline-flex items-center gap-1.5 text-xs text-[#666666] hover:text-[#111111]">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Web Hosting
        </Link>

        <AdminPageHeader
          title={`${providerSvc.packageName || "Hosting"} ? ${providerSvc.name}`}
          subtitle={`Internal Service ID: ${providerSvc.internalServiceId ?? providerSvc.id} ? Account: ${providerSvc.username || providerSvc.providerRef || "?"}`}
          actions={<AdminBadge status={providerSvc.status} />}
        />

        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-4">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => runAction({ action: "hosting.inspect", serviceId })} className="h-9 px-3 rounded border border-[#EAEAEA] font-medium cursor-pointer">
              Inspect Account
            </button>
            {suspended ? (
              <button type="button" onClick={() => runAction({ action: "hosting.unsuspend", serviceId })} className="h-9 px-3 rounded bg-[#111111] text-white font-medium cursor-pointer">
                Unsuspend
              </button>
            ) : (
              <button type="button" onClick={() => runAction({ action: "hosting.suspend", serviceId, reason: "Suspended by Virtanis administrator" })} className="h-9 px-3 rounded bg-[#111111] text-white font-medium cursor-pointer">
                Suspend
              </button>
            )}
            <button type="button" onClick={() => runAction({ action: "hosting.syncUsage", serviceId })} className="h-9 px-3 rounded border border-[#EAEAEA] font-medium cursor-pointer">
              Sync Usage
            </button>
            <button type="button" onClick={() => runAction({ action: "hosting.sslInspect", serviceId })} className="h-9 px-3 rounded border border-[#EAEAEA] font-medium cursor-pointer">
              Inspect SSL
            </button>
            <button type="button" onClick={() => runAction({ action: "hosting.sslEnable", serviceId })} className="h-9 px-3 rounded border border-[#EAEAEA] font-medium cursor-pointer">
              Enable AutoSSL
            </button>
            <button type="button" onClick={() => runAction({ action: "hosting.backupsList", serviceId })} className="h-9 px-3 rounded border border-[#EAEAEA] font-medium cursor-pointer">
              List Backups
            </button>
            <button
              type="button"
              disabled={terminated}
              onClick={() => setConfirmTerminate(true)}
              className="h-9 px-3 rounded border border-[#dc2626] text-[#dc2626] font-medium cursor-pointer disabled:opacity-40"
            >
              Terminate Account
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#EAEAEA]">
            <label className="space-y-1">
              <span className="text-[#666666]">Change WHM Package</span>
              <div className="flex gap-2">
                <input value={newPackage} onChange={(e) => setNewPackage(e.target.value)} placeholder={providerSvc.packageName || "virtanis_v_start"} className="flex-1 h-9 px-3 rounded border border-[#EAEAEA]" />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newPackage.trim()) return;
                    const ok = await runAction({ action: "hosting.changePackage", serviceId, packageName: newPackage.trim() });
                    if (ok) setNewPackage("");
                  }}
                  className="h-9 px-3 rounded bg-[#111111] text-white font-medium cursor-pointer"
                >
                  Apply Package
                </button>
              </div>
            </label>
            <label className="space-y-1">
              <span className="text-[#666666]">Reset cPanel Password</span>
              <div className="flex gap-2">
                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" placeholder="Min 10 characters" className="flex-1 h-9 px-3 rounded border border-[#EAEAEA]" />
                <button
                  type="button"
                  onClick={async () => {
                    if (newPassword.length < 10) return;
                    const ok = await runAction({ action: "hosting.changePassword", serviceId, password: newPassword });
                    if (ok) setNewPassword("");
                  }}
                  className="h-9 px-3 rounded bg-[#111111] text-white font-medium cursor-pointer"
                >
                  Update Password
                </button>
              </div>
            </label>
          </div>
        </div>

        <div className="flex gap-1 border-b border-[#EAEAEA]">
          {(["overview", "resources", "provider", "billing"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-xs font-medium border-b-2 capitalize cursor-pointer ${
                tab === t ? "border-[#111111] text-[#111111]" : "border-transparent text-[#666666]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === "overview" && (
          <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 max-w-2xl text-xs">
            <dl className="divide-y divide-[#EAEAEA]">
              <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Primary Domain</dt><dd className="font-mono">{providerSvc.name}</dd></div>
              <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Hosting Service ID</dt><dd className="font-mono">{providerSvc.id}</dd></div>
              <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Internal Service ID</dt><dd className="font-mono">{providerSvc.internalServiceId ?? "?"}</dd></div>
              <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Status</dt><dd><AdminBadge status={providerSvc.status} /></dd></div>
              <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Created</dt><dd>{providerSvc.createdAt.slice(0, 19).replace("T", " ")}</dd></div>
            </dl>
          </div>
        )}

        {tab === "resources" && (
          <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 max-w-2xl space-y-3 text-xs">
            <p><strong>WHM Package:</strong> {providerSvc.packageName || "?"}</p>
            <p><strong>Server:</strong> {providerSvc.serverName || "?"}</p>
            <p><strong>IP Address:</strong> <span className="font-mono">{providerSvc.ipAddress || "?"}</span></p>
            <p className="text-[#666666]">Use Sync Usage to refresh disk, bandwidth, mailbox and database metrics. Unavailable metrics are stored as unavailable rather than zero.</p>
          </div>
        )}

        {tab === "provider" && (
          <div className="space-y-4 max-w-3xl">
            <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-2">
              <p><strong>Provider:</strong> {providerSvc.providerName || "?"}</p>
              <p><strong>Provider Account Reference:</strong> <span className="font-mono">{providerSvc.username || providerSvc.providerRef || "?"}</span></p>
              <p><strong>Server Hostname:</strong> <span className="font-mono">{providerSvc.serverName || "?"}</span></p>
            </div>
            <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-3">
              <h2 className="text-sm font-semibold">Provider Operation History</h2>
              {operations.length === 0 ? (
                <p className="text-[#666666]">No operations recorded for this account yet.</p>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                      <th className="px-3 py-2">Operation</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Actor</th>
                      <th className="px-3 py-2">Started</th>
                      <th className="px-3 py-2">Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAEAEA]">
                    {operations.slice(0, 50).map((op) => (
                      <tr key={op.id}>
                        <td className="px-3 py-2 font-mono">{op.operation}</td>
                        <td className="px-3 py-2"><AdminBadge status={op.status} /></td>
                        <td className="px-3 py-2 text-[#666666]">{op.actorType ?? "?"}: {op.actorId ?? "?"}</td>
                        <td className="px-3 py-2 text-[#666666]">{op.startedAt.slice(0, 19).replace("T", " ")}</td>
                        <td className="px-3 py-2 text-[#dc2626]">{op.errorCode ? `${op.errorCode}: ${op.errorMessage ?? ""}` : "?"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {tab === "billing" && (
          <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 max-w-2xl text-xs">
            <p className="text-[#666666]">Billing details are managed on the customer subscription.</p>
          </div>
        )}

        <AdminConfirmDialog
          open={confirmTerminate}
          title={`Terminate ${providerSvc.name}?`}
          description="This permanently removes the cPanel account at the WHM provider. The internal subscription is marked Expired. This cannot be undone."
          confirmLabel="Terminate Account"
          destructive
          onCancel={() => setConfirmTerminate(false)}
          onConfirm={async () => {
            setConfirmTerminate(false);
            await runAction({
              action: "hosting.terminate",
              serviceId,
              confirm: providerSvc.username || providerSvc.providerRef || providerSvc.name || "TERMINATE",
            });
          }}
        />
      </div>
    );
  }

  // Legacy snapshot-backed hosting service detail
  const svc = legacySvc!;
  const profit = svc.sellingPriceDzd - svc.supplierCostDzd;

  return (
    <div className="space-y-5">
      <Link href="/admin/hosting" className="inline-flex items-center gap-1.5 text-xs text-[#666666] hover:text-[#111111]">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Web Hosting
      </Link>

      <AdminPageHeader
        title={`${svc.name} ? ${svc.domainOrHost}`}
        subtitle={`Service ID: ${svc.id} ? Customer: ${svc.customerName}`}
        actions={<AdminBadge status={svc.status} />}
      />

      <div className="flex gap-1 border-b border-[#EAEAEA]">
        {(["overview", "resources", "provider", "billing"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-xs font-medium border-b-2 capitalize cursor-pointer ${
              tab === t ? "border-[#111111] text-[#111111]" : "border-transparent text-[#666666]"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 max-w-2xl text-xs">
          <dl className="divide-y divide-[#EAEAEA]">
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Customer</dt><dd>{svc.customerName}</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Primary Domain</dt><dd className="font-mono">{svc.domainOrHost}</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Server</dt><dd>{svc.serverName}</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Created</dt><dd>{svc.startDate}</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Next Renewal</dt><dd>{svc.nextDueDate}</dd></div>
          </dl>
        </div>
      )}

      {tab === "resources" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 max-w-2xl space-y-3 text-xs">
          <p><strong>Disk Usage:</strong> {svc.diskUsedGb ?? 0} GB / {svc.diskLimitGb ?? 0} GB</p>
          <p><strong>Quota Enforcement:</strong> {svc.softQuota ? "Soft Quota (Notice before throttle)" : "Hard Container Limit"}</p>
        </div>
      )}

      {tab === "provider" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 max-w-2xl space-y-2 text-xs">
          <p><strong>Provider:</strong> {svc.providerName}</p>
          <p><strong>Provider Account ID:</strong> <span className="font-mono">{svc.providerResourceId}</span></p>
          <p><strong>Server Hostname:</strong> <span className="font-mono">{svc.serverName}</span></p>
        </div>
      )}

      {tab === "billing" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 max-w-2xl text-xs">
          <dl className="divide-y divide-[#EAEAEA]">
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Customer Selling Price</dt><dd>{svc.sellingPriceDzd.toLocaleString("en-US")} DA</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Estimated Supplier Cost</dt><dd>{svc.supplierCostDzd.toLocaleString("en-US")} DA</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Profit Estimate</dt><dd className="font-semibold text-emerald-700">{profit.toLocaleString("en-US")} DA</dd></div>
          </dl>
        </div>
      )}
    </div>
  );
}
