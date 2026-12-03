"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminHostingDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading } = useAdmin();
  const [tab, setTab] = useState<"overview" | "resources" | "provider" | "billing">("overview");

  if (loading) return <AdminLoadingState />;
  const svc = data?.services.find((s) => s.id === params.id);
  if (!data || !svc) {
    return (
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center">
        <p className="text-sm text-[#666666]">Hosting account not found.</p>
      </div>
    );
  }

  const profit = svc.sellingPriceDzd - svc.supplierCostDzd;

  return (
    <div className="space-y-5">
      <Link href="/admin/hosting" className="inline-flex items-center gap-1.5 text-xs text-[#666666] hover:text-[#111111]">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Web Hosting
      </Link>

      <AdminPageHeader
        title={`${svc.name} — ${svc.domainOrHost}`}
        subtitle={`Service ID: ${svc.id} • Customer: ${svc.customerName}`}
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
