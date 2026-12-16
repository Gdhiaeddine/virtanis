"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Clock, Globe, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { usePortal } from "../_components/PortalContext";
import {
  ConfirmDialog,
  DashboardLoadingState,
  DataTable,
  PageHeader,
  StatCard,
  StatusBadge,
} from "../_components/ui";
import type { DomainRecord } from "@/lib/portal-types";

export default function DomainsPage() {
  const { data, loading, runAction } = usePortal();
  const [confirmRenewId, setConfirmRenewId] = useState<string | null>(null);

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  const renewTarget = data.domains.find((d) => d.id === confirmRenewId);

  const total = data.domains.length;
  const active = data.domains.filter((d) => d.status === "Active").length;
  const expiring = data.domains.filter((d) => d.status === "Expiring Soon").length;
  const pending = data.domains.filter((d) => d.status === "Pending").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Domains"
        subtitle="Manage your domain names and registration settings."
        showDemoBadge={data.domains.some((d) => d.isDemo)}
        actions={
          <Link
            href="/#domains"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-sm font-medium hover:bg-zinc-800"
          >
            <Plus className="w-4 h-4 text-[#ef4444]" />
            Register New Domain
          </Link>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Domains" value={total} icon={Globe} />
        <StatCard label="Active Domains" value={active} icon={ShieldCheck} />
        <StatCard label="Expiring Soon" value={expiring} icon={Clock} />
        <StatCard
          label="Pending Registration"
          value={pending}
          icon={RefreshCw}
        />
      </div>

      <DataTable<DomainRecord>
        rows={data.domains}
        rowKey={(d) => d.id}
        searchPlaceholder="Search domains..."
        searchFilter={(d, q) =>
          d.name.toLowerCase().includes(q) ||
          d.registrar.toLowerCase().includes(q)
        }
        filterOptions={["Active", "Expiring Soon", "Pending", "Expired"]}
        filterFn={(d, val) => d.status === val}
        emptyMessage="No domains registered in your account yet."
        columns={[
          {
            key: "name",
            header: "Domain Name",
            sortValue: (d) => d.name,
            render: (d) => (
              <Link
                href={`/dashboard/domains/${d.id}`}
                className="font-mono text-xs font-semibold text-[#111111] hover:text-[#dc2626]"
              >
                {d.name}
              </Link>
            ),
          },
          {
            key: "registeredAt",
            header: "Registration Date",
            sortValue: (d) => d.registeredAt,
            render: (d) => <span className="text-[#666666]">{d.registeredAt}</span>,
          },
          {
            key: "expiresAt",
            header: "Expiration Date",
            sortValue: (d) => d.expiresAt,
            render: (d) => <span className="text-[#111111]">{d.expiresAt}</span>,
          },
          {
            key: "autoRenew",
            header: "Auto Renewal",
            render: (d) => (
              <button
                type="button"
                onClick={() =>
                  runAction({
                    action: "domain.toggleAutoRenew",
                    domainId: d.id,
                  })
                }
                className={`px-2.5 py-1 rounded-md border text-xs font-medium cursor-pointer ${
                  d.autoRenew
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-[#EAEAEA] bg-[#FAFAFA] text-[#666666]"
                }`}
              >
                {d.autoRenew ? "Enabled" : "Disabled"}
              </button>
            ),
          },
          {
            key: "status",
            header: "Status",
            sortValue: (d) => d.status,
            render: (d) => <StatusBadge status={d.status} />,
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (d) => (
              <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                <Link
                  href={`/dashboard/domains/${d.id}`}
                  className="h-8 px-2.5 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium text-[#111111] hover:bg-[#F3F3F3] inline-flex items-center"
                >
                  Manage
                </Link>
                <button
                  type="button"
                  onClick={() => setConfirmRenewId(d.id)}
                  className="h-8 px-2.5 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium text-[#111111] hover:bg-[#F3F3F3] cursor-pointer"
                >
                  Renew
                </button>
                <Link
                  href={`/dashboard/dns?domain=${encodeURIComponent(d.name)}`}
                  className="h-8 px-2.5 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium text-[#666666] hover:text-[#111111] inline-flex items-center"
                >
                  DNS
                </Link>
              </div>
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={Boolean(confirmRenewId)}
        title={`Renew ${renewTarget?.name ?? "Domain"} for 1 Year?`}
        description={`This will charge the renewal fee (${
          renewTarget ? renewTarget.renewalPriceDzd.toLocaleString("en-US") : "—"
        } DA) and extend the registration expiration by one year.`}
        confirmLabel="Renew Domain"
        onCancel={() => setConfirmRenewId(null)}
        onConfirm={async () => {
          const id = confirmRenewId;
          setConfirmRenewId(null);
          if (!id) return;
          await runAction({ action: "domain.renew", domainId: id });
        }}
      />
    </div>
  );
}
