"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../../_components/ui";
import type { ProvisioningJob } from "@/lib/admin-types";

export default function AdminProvisioningQueuePage() {
  const { data, loading, runAction } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Provisioning Queue"
        subtitle="Idempotent automated provisioning jobs across hosting panels, Proxmox, and domain registrars."
      />
      <AdminDataTable<ProvisioningJob>
        rows={data.provisioningJobs}
        rowKey={(j) => j.id}
        searchPlaceholder="Search jobs by ID, order, or customer..."
        searchFilter={(j, q) => j.id.toLowerCase().includes(q) || j.orderId.toLowerCase().includes(q) || j.customerName.toLowerCase().includes(q)}
        filterOptions={["Queued", "Processing", "Completed", "Failed", "Retrying", "Cancelled"]}
        filterFn={(j, v) => j.status === v}
        columns={[
          { key: "id", header: "Job ID", render: (j) => <span className="font-mono font-semibold">{j.id}</span> },
          { key: "customerName", header: "Customer", render: (j) => <span>{j.customerName}</span> },
          { key: "orderId", header: "Order", render: (j) => <span className="font-mono">{j.orderId}</span> },
          { key: "serviceName", header: "Service", render: (j) => <span>{j.serviceName}</span> },
          { key: "operation", header: "Operation", render: (j) => <span className="font-mono text-[11px]">{j.operation}</span> },
          { key: "attempts", header: "Attempts", render: (j) => <span>{j.attempts}</span> },
          { key: "status", header: "Status", render: (j) => <AdminBadge status={j.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (j) =>
              j.status === "Failed" ? (
                <button
                  type="button"
                  onClick={() => runAction({ action: "job.retry", jobId: j.id })}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded bg-[#111111] text-white text-xs cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Retry Job
                </button>
              ) : (
                <span className="text-[11px] text-[#666666]">{j.providerResponse.slice(0, 28)}</span>
              ),
          },
        ]}
      />
    </div>
  );
}
