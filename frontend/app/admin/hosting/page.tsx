"use client";

import React, { useState } from "react";
import Link from "next/link";
import { HardDrive, Server } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import {
  AdminBadge,
  AdminConfirmDialog,
  AdminDataTable,
  AdminLoadingState,
  AdminPageHeader,
  AdminStatCard,
} from "../_components/ui";
import type { AdminService } from "@/lib/admin-types";

export default function AdminHostingPage() {
  const { data, loading, runAction } = useAdmin();
  const [confirmSuspend, setConfirmSuspend] = useState<AdminService | null>(null);
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const hosting = data.services.filter((s) => s.type === "Web Hosting");
  const totalAlloc = hosting.reduce((sum, h) => sum + (h.diskLimitGb ?? 0), 0);

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Web Hosting Management"
        subtitle="Manage shared hosting containers, panel synchronization, and quotas."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <AdminStatCard label="Total Hosting Accounts" value={hosting.length} icon={Server} />
        <AdminStatCard label="Active Accounts" value={hosting.filter((h) => h.status === "Active").length} icon={Server} />
        <AdminStatCard label="Suspended Accounts" value={hosting.filter((h) => h.status === "Suspended").length} icon={Server} />
        <AdminStatCard label="Allocated Storage" value={`${totalAlloc} GB`} icon={HardDrive} />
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
    </div>
  );
}
