"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, PauseCircle, Server, XCircle } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import { usePermissions } from "../_components/usePermissions";
import {
  AdminBadge,
  AdminConfirmDialog,
  AdminDataTable,
  AdminLoadingState,
  AdminPageHeader,
  AdminStatCard,
} from "../_components/ui";
import type { AdminService } from "@/lib/admin-types";

export default function AdminServicesPage() {
  const { data, loading, runAction } = useAdmin();
  const { can } = usePermissions();
  const [confirmSvc, setConfirmSvc] = useState<AdminService | null>(null);

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const canToggleService = can("service.toggleStatus");

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="All Services"
        subtitle="Centralized management of Virtanis services mapped to external provider resource IDs."
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <AdminStatCard label="Total Services" value={data.services.length} icon={Server} />
        <AdminStatCard label="Active" value={data.services.filter((s) => s.status === "Active").length} icon={CheckCircle2} />
        <AdminStatCard label="Pending" value={data.services.filter((s) => s.status === "Pending" || s.status === "Provisioning").length} icon={Clock} />
        <AdminStatCard label="Suspended" value={data.services.filter((s) => s.status === "Suspended").length} icon={PauseCircle} />
        <AdminStatCard label="Expired" value={data.services.filter((s) => s.status === "Expired").length} icon={XCircle} />
      </div>

      <AdminDataTable<AdminService>
        rows={data.services}
        rowKey={(s) => s.id}
        searchPlaceholder="Search by Virtanis ID, provider ID, customer, or domain..."
        searchFilter={(s, q) =>
          s.id.toLowerCase().includes(q) ||
          s.providerResourceId.toLowerCase().includes(q) ||
          s.customerName.toLowerCase().includes(q) ||
          s.domainOrHost.toLowerCase().includes(q)
        }
        filterOptions={["Active", "Suspended", "Expired", "Pending", "Provisioning"]}
        filterFn={(s, v) => s.status === v}
        exportFileName="virtanis-services"
        columns={[
          {
            key: "id",
            header: "Service ID",
            sortValue: (s) => s.id,
            render: (s) => (
              <div>
                <p className="font-mono font-semibold">{s.id}</p>
                <p className="font-mono text-[10px] text-[#777777]">{s.providerResourceId}</p>
              </div>
            ),
          },
          {
            key: "customerName",
            header: "Customer",
            render: (s) => (
              <Link href={`/admin/customers/${s.customerId}`} className="font-medium hover:text-[#dc2626]">
                {s.customerName}
              </Link>
            ),
          },
          {
            key: "name",
            header: "Service",
            render: (s) => (
              <div>
                <p className="font-medium">{s.name}</p>
                <p className="font-mono text-[11px] text-[#666666]">{s.domainOrHost}</p>
              </div>
            ),
          },
          { key: "type", header: "Type", render: (s) => <span>{s.type}</span> },
          { key: "providerName", header: "Provider", render: (s) => <span className="text-[#666666]">{s.providerName}</span> },
          { key: "nextDueDate", header: "Next Due", sortValue: (s) => s.nextDueDate, render: (s) => <span>{s.nextDueDate}</span> },
          { key: "status", header: "Status", render: (s) => <AdminBadge status={s.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (s) => (
              <div className="inline-flex items-center gap-2">
                {canToggleService && s.status === "Active" ? (
                  <button type="button" onClick={() => setConfirmSvc(s)} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                    Suspend
                  </button>
                ) : null}
                {canToggleService && s.status !== "Active" ? (
                  <button
                    type="button"
                    onClick={() => runAction({ action: "service.toggleStatus", serviceId: s.id, status: "Active" })}
                    className="text-xs text-emerald-700 hover:underline cursor-pointer"
                  >
                    Unsuspend
                  </button>
                ) : null}
              </div>
            ),
          },
        ]}
      />

      {canToggleService && (
        <AdminConfirmDialog
          open={Boolean(confirmSvc)}
          title={`Suspend ${confirmSvc?.name ?? "Service"}?`}
          description={`Suspending ${confirmSvc?.id ?? ""} will halt traffic on ${confirmSvc?.domainOrHost ?? ""} via the provider API.`}
          confirmLabel="Suspend Service"
          destructive
          onCancel={() => setConfirmSvc(null)}
          onConfirm={async () => {
            const target = confirmSvc;
            setConfirmSvc(null);
            if (!target) return;
            await runAction({ action: "service.toggleStatus", serviceId: target.id, status: "Suspended" });
          }}
        />
      )}
    </div>
  );
}
