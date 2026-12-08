"use client";

import React from "react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../../_components/ui";
import type { AuditLogEntry } from "@/lib/admin-types";

export default function AdminActivityLogsPage() {
  const { data, loading } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Activity Logs" subtitle="Immutable audit trail of staff actions, RBAC checks, and system changes." />
      <AdminDataTable<AuditLogEntry>
        rows={data.auditLogs}
        rowKey={(l) => l.id}
        searchPlaceholder="Search logs by staff, action, or resource..."
        searchFilter={(l, q) =>
          l.staffName.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          l.resource.toLowerCase().includes(q)
        }
        filterOptions={["Success", "Denied", "Failed"]}
        filterFn={(l, v) => l.result === v}
        exportFileName="virtanis-audit-logs"
        columns={[
          { key: "timestamp", header: "Date & Time", sortValue: (l) => l.timestamp, render: (l) => <span className="text-[#666666]">{l.timestamp.slice(0, 19).replace("T", " ")}</span> },
          { key: "staffName", header: "Staff Member", render: (l) => <span className="font-medium">{l.staffName}</span> },
          { key: "action", header: "Action", render: (l) => <span>{l.action}</span> },
          { key: "resource", header: "Resource", render: (l) => <span className="font-mono">{l.resource}</span> },
          { key: "ipAddress", header: "IP Address", render: (l) => <span className="font-mono text-[#666666]">{l.ipAddress}</span> },
          { key: "result", header: "Result", render: (l) => <AdminBadge status={l.result} /> },
        ]}
      />
    </div>
  );
}
