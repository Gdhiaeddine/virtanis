"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Clock, Globe } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import {
  AdminBadge,
  AdminConfirmDialog,
  AdminDataTable,
  AdminLoadingState,
  AdminPageHeader,
  AdminStatCard,
} from "../_components/ui";
import type { AdminDomain } from "@/lib/admin-types";

export default function AdminDomainsPage() {
  const { data, loading, runAction } = useAdmin();
  const [confirmRenew, setConfirmRenew] = useState<AdminDomain | null>(null);
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Domains Management"
        subtitle="Manage customer domains, NIC.DZ / ICANN registrar operations, and DNS delegation."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <AdminStatCard label="Total Domains" value={data.domains.length} icon={Globe} />
        <AdminStatCard label="Active" value={data.domains.filter((d) => d.status === "Active").length} icon={CheckCircle2} />
        <AdminStatCard label="Expiring Soon" value={data.domains.filter((d) => d.status === "Expiring Soon").length} icon={Clock} />
        <AdminStatCard label="Pending / Failed" value={data.domains.filter((d) => d.status === "Pending" || d.status === "Failed").length} icon={AlertCircle} />
      </div>

      <AdminDataTable<AdminDomain>
        rows={data.domains}
        rowKey={(d) => d.id}
        searchPlaceholder="Search domains or customers..."
        searchFilter={(d, q) => d.domain.toLowerCase().includes(q) || d.customerName.toLowerCase().includes(q)}
        filterOptions={["Active", "Expiring Soon", "Pending", "Failed"]}
        filterFn={(d, v) => d.status === v}
        exportFileName="virtanis-domains"
        columns={[
          {
            key: "domain",
            header: "Domain",
            sortValue: (d) => d.domain,
            render: (d) => (
              <Link href={`/admin/domains/${d.id}`} className="font-mono font-semibold text-[#111111] hover:text-[#dc2626]">
                {d.domain}
              </Link>
            ),
          },
          { key: "customerName", header: "Customer", render: (d) => <Link href={`/admin/customers/${d.customerId}`} className="hover:underline">{d.customerName}</Link> },
          { key: "registrar", header: "Registrar", render: (d) => <span className="text-[#666666]">{d.registrar}</span> },
          { key: "expiresAt", header: "Expiration", sortValue: (d) => d.expiresAt, render: (d) => <span>{d.expiresAt}</span> },
          { key: "autoRenew", header: "Auto-Renew", render: (d) => <span>{d.autoRenew ? "Enabled" : "Disabled"}</span> },
          { key: "status", header: "Status", render: (d) => <AdminBadge status={d.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (d) => (
              <div className="inline-flex items-center gap-2">
                <Link href={`/admin/domains/${d.id}`} className="text-xs font-medium hover:underline">Details</Link>
                <button type="button" onClick={() => setConfirmRenew(d)} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                  Renew
                </button>
              </div>
            ),
          },
        ]}
      />

      <AdminConfirmDialog
        open={Boolean(confirmRenew)}
        title={`Renew ${confirmRenew?.domain ?? "Domain"} for 1 Year?`}
        description={`This charges the renewal fee (${confirmRenew?.renewalPriceDzd.toLocaleString("en-US") ?? ""} DA) and extends the domain by one year via the registrar API.`}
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
