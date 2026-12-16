"use client";

import React, { useState } from "react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminConfirmDialog, AdminLoadingState, AdminPageHeader } from "../../_components/ui";
import type { AdminDomain } from "@/lib/admin-types";

export default function AdminExpirationsPage() {
  const { data, loading, runAction } = useAdmin();
  const [confirmRenew, setConfirmRenew] = useState<AdminDomain | null>(null);
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Expiration Management"
        subtitle={`Grace period policy: ${data.settings.gracePeriodDays} days after expiration before automated suspension.`}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">Domains Approaching Expiration</h2>
          {data.domains.map((d) => (
            <div key={d.id} className="flex items-center justify-between py-2 border-b border-[#EAEAEA]">
              <div>
                <p className="font-mono font-semibold">{d.domain}</p>
                <p className="text-[#666666]">{d.customerName} • Expires {d.expiresAt}</p>
              </div>
              <div className="flex items-center gap-2">
                <AdminBadge status={d.status} />
                <button type="button" onClick={() => setConfirmRenew(d)} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                  Renew
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">Overdue Invoices</h2>
          {data.invoices.filter((i) => i.status === "Overdue" || i.status === "Unpaid").map((i) => (
            <div key={i.id} className="flex items-center justify-between py-2 border-b border-[#EAEAEA]">
              <div>
                <p className="font-mono font-semibold">{i.invoiceNumber}</p>
                <p className="text-[#666666]">{i.customerName} • Due {i.dueDate}</p>
              </div>
              <AdminBadge status={i.status} />
            </div>
          ))}
        </div>
      </div>

      <AdminConfirmDialog
        open={Boolean(confirmRenew)}
        title={`Renew ${confirmRenew?.domain ?? "Domain"} for 1 Year?`}
        description={`This charges the renewal fee (${confirmRenew?.renewalPriceDzd.toLocaleString("en-US") ?? ""} DA) and extends ${confirmRenew?.customerName ?? "the customer"}'s domain by one year.`}
        confirmLabel="Renew Domain"
        onCancel={() => setConfirmRenew(null)}
        onConfirm={async () => {
          const target = confirmRenew;
          setConfirmRenew(null);
          if (!target) return;
          await runAction({ action: "domain.renew", domainId: target.id });
        }}
      />
    </div>
  );
}
