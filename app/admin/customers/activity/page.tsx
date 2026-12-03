"use client";

import React from "react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../../_components/ui";
import type { AuditLogEntry } from "@/lib/admin-types";

export default function CustomerActivityPage() {
  const { data, loading } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Customer Activity"
        subtitle="Audit trail of customer logins, service changes, and billing actions."
      />
      <AdminDataTable<AuditLogEntry>
        rows={data.auditLogs}
        rowKey={(l) => l.id}
        searchPlaceholder="Search activity..."
        searchFilter={(l, q) => l.action.toLowerCase().includes(q) || l.resource.toLowerCase().includes(q)}
        columns={[
          { key: "timestamp", header: "Time", sortValue: (l) => l.timestamp, render: (l) => <span className="text-[#666666]">{l.timestamp.slice(0, 16).replace("T", " ")}</span> },
          { key: "action", header: "Action", render: (l) => <span className="font-medium">{l.action}</span> },
          { key: "resource", header: "Resource", render: (l) => <span className="font-mono">{l.resource}</span> },
          { key: "ipAddress", header: "IP", render: (l) => <span className="font-mono text-[#666666]">{l.ipAddress}</span> },
          { key: "result", header: "Result", render: (l) => <AdminBadge status={l.result} /> },
        ]}
      />
    </div>
  );
}
