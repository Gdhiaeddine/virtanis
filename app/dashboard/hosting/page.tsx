"use client";

import React from "react";
import Link from "next/link";
import { Plus, Server } from "lucide-react";
import { usePortal } from "../_components/PortalContext";
import {
  DashboardLoadingState,
  DataTable,
  PageHeader,
  StatusBadge,
} from "../_components/ui";
import type { HostingServiceRecord } from "@/lib/portal-types";

export default function WebHostingPage() {
  const { data, loading } = usePortal();

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Web Hosting"
        subtitle="Manage your websites and hosting subscriptions."
        showDemoBadge={data.hosting.some((h) => h.isDemo)}
        actions={
          <Link
            href="/checkout?service=web-hosting"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-sm font-medium hover:bg-zinc-800"
          >
            <Plus className="w-4 h-4 text-[#ef4444]" />
            Order Hosting
          </Link>
        }
      />

      <DataTable<HostingServiceRecord>
        rows={data.hosting}
        rowKey={(h) => h.id}
        searchPlaceholder="Search hosting plans or domains..."
        searchFilter={(h, q) =>
          h.planName.toLowerCase().includes(q) ||
          h.primaryDomain.toLowerCase().includes(q) ||
          h.serverName.toLowerCase().includes(q)
        }
        filterOptions={[
          "Active",
          "Pending",
          "Suspended",
          "Expired",
          "Provisioning",
        ]}
        filterFn={(h, v) => h.status === v}
        emptyMessage="No web hosting subscriptions found."
        columns={[
          {
            key: "planName",
            header: "Hosting Plan",
            sortValue: (h) => h.planName,
            render: (h) => (
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#777777]" />
                <Link
                  href={`/dashboard/hosting/${h.id}`}
                  className="font-medium text-[#111111] hover:text-[#dc2626]"
                >
                  {h.planName}
                </Link>
              </div>
            ),
          },
          {
            key: "primaryDomain",
            header: "Primary Domain",
            sortValue: (h) => h.primaryDomain,
            render: (h) => (
              <span className="font-mono text-xs text-[#111111]">
                {h.primaryDomain}
              </span>
            ),
          },
          {
            key: "serverName",
            header: "Server",
            render: (h) => (
              <span className="text-xs text-[#666666]">{h.serverName}</span>
            ),
          },
          {
            key: "storage",
            header: "Storage Usage",
            render: (h) => {
              const pct = Math.min(
                100,
                Math.round((h.diskUsedGb / h.diskLimitGb) * 100)
              );
              return (
                <div className="w-36 space-y-1">
                  <div className="text-xs text-[#111111]">
                    {h.diskUsedGb} / {h.diskLimitGb} GB
                    {h.softQuota ? " (soft)" : ""}
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#EFEFEF]">
                    <div
                      className="h-full rounded-full bg-[#111111]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            },
          },
          {
            key: "status",
            header: "Status",
            render: (h) => <StatusBadge status={h.status} />,
          },
          {
            key: "renewsAt",
            header: "Next Due Date",
            sortValue: (h) => h.renewsAt,
            render: (h) => <span className="text-[#666666]">{h.renewsAt}</span>,
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (h) => (
              <Link
                href={`/dashboard/hosting/${h.id}`}
                className="inline-flex items-center h-8 px-3 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium text-[#111111] hover:bg-[#F3F3F3]"
              >
                Manage
              </Link>
            ),
          },
        ]}
      />
    </div>
  );
}
