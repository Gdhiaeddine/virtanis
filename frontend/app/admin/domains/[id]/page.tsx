"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Lock, RefreshCw } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { usePermissions } from "../../_components/usePermissions";
import { AdminBadge, AdminConfirmDialog, AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminDomainDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, runAction } = useAdmin();
  const { can } = usePermissions();
  const [tab, setTab] = useState<"overview" | "registrar" | "dns" | "billing">("overview");
  const [confirmUnlock, setConfirmUnlock] = useState(false);
  const [confirmRenew, setConfirmRenew] = useState(false);

  if (loading) return <AdminLoadingState />;
  const dom = data?.domains.find((d) => d.id === params.id);
  if (!data || !dom) {
    return (
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center">
        <p className="text-sm text-[#666666]">Domain not found.</p>
      </div>
    );
  }

  const canToggleLock = can("domain.toggleLock");
  const canRenew = can("domain.renew");

  return (
    <div className="space-y-5">
      <Link href="/admin/domains" className="inline-flex items-center gap-1.5 text-xs text-[#666666] hover:text-[#111111]">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Domains
      </Link>

      <AdminPageHeader
        title={dom.domain}
        subtitle={`Customer: ${dom.customerName} • Registrar ID: ${dom.registrarDomainId}`}
        actions={
          <div className="flex items-center gap-2">
            <AdminBadge status={dom.status} />
            {canToggleLock && (
              <button
                type="button"
                onClick={() => {
                  if (dom.locked) setConfirmUnlock(true);
                  else void runAction({ action: "domain.toggleLock", domainId: dom.id });
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded border border-[#EAEAEA] bg-white text-xs font-medium cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" /> {dom.locked ? "Unlock" : "Lock"}
              </button>
            )}
            {canRenew && (
              <button type="button" onClick={() => setConfirmRenew(true)} className="inline-flex items-center gap-1.5 h-8 px-3 rounded bg-[#111111] text-white text-xs font-medium cursor-pointer">
                <RefreshCw className="w-3.5 h-3.5" /> Renew
              </button>
            )}
          </div>
        }
      />

      <div className="flex gap-1 border-b border-[#EAEAEA]">
        {(["overview", "registrar", "dns", "billing"] as const).map((t) => (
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
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Domain</dt><dd className="font-mono font-semibold">{dom.domain}</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Registrant Customer</dt><dd>{dom.customerName}</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Registered</dt><dd>{dom.registeredAt}</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Expires</dt><dd>{dom.expiresAt}</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Transfer Lock</dt><dd>{dom.locked ? "Locked" : "Unlocked"}</dd></div>
          </dl>
        </div>
      )}

      {tab === "registrar" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 max-w-2xl text-xs space-y-2">
          <p><strong>Provider:</strong> {dom.registrar}</p>
          <p><strong>Registrar Domain ID:</strong> <span className="font-mono">{dom.registrarDomainId}</span></p>
          <p className="text-[#777777] pt-2">Registrar API credentials are encrypted server-side and never exposed.</p>
        </div>
      )}

      {tab === "dns" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 max-w-2xl text-xs space-y-2">
          <p><strong>DNS Provider:</strong> {dom.dnsProvider}</p>
          <p><strong>DNSSEC:</strong> {dom.dnssecEnabled ? "Enabled" : "Disabled"}</p>
          <p><strong>Nameservers:</strong> <span className="font-mono">{dom.nameservers.join(", ")}</span></p>
        </div>
      )}

      {tab === "billing" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 max-w-2xl text-xs">
          <dl className="divide-y divide-[#EAEAEA]">
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Supplier Cost</dt><dd>{dom.purchasePriceDzd.toLocaleString("en-US")} DA</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Customer Selling Price</dt><dd>{dom.sellingPriceDzd.toLocaleString("en-US")} DA</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Renewal Price</dt><dd className="font-semibold">{dom.renewalPriceDzd.toLocaleString("en-US")} DA / yr</dd></div>
          </dl>
        </div>
      )}

      <AdminConfirmDialog
        open={confirmUnlock}
        title={`Unlock ${dom.domain}?`}
        description={`Disabling the transfer lock on ${dom.domain} allows registrar transfer requests to leave Virtanis. Only proceed if the customer authorized the transfer.`}
        confirmLabel="Unlock Domain"
        destructive
        onCancel={() => setConfirmUnlock(false)}
        onConfirm={async () => {
          setConfirmUnlock(false);
          await runAction({ action: "domain.toggleLock", domainId: dom.id });
        }}
      />

      <AdminConfirmDialog
        open={confirmRenew}
        title={`Renew ${dom.domain} for 1 Year?`}
        description={`This charges the renewal fee (${dom.renewalPriceDzd.toLocaleString("en-US")} DA) and extends ${dom.domain} by one year via the registrar API.`}
        confirmLabel="Renew Domain"
        onCancel={() => setConfirmRenew(false)}
        onConfirm={async () => {
          setConfirmRenew(false);
          await runAction({ action: "domain.renew", domainId: dom.id });
        }}
      />
    </div>
  );
}
