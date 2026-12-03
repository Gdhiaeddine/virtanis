"use client";

import React, { useState } from "react";
import { useAdmin } from "../_components/AdminContext";
import {
  AdminBadge,
  AdminConfirmDialog,
  AdminDataTable,
  AdminLoadingState,
  AdminPageHeader,
} from "../_components/ui";
import type { AdminBackup } from "@/lib/admin-types";

export default function AdminBackupsPage() {
  const { data, loading, runAction } = useAdmin();
  const [confirmBkp, setConfirmBkp] = useState<AdminBackup | null>(null);

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Backups Management"
        subtitle="Centralized backup health, retention policies, and audited restoration."
      />
      <AdminDataTable<AdminBackup>
        rows={data.backups}
        rowKey={(b) => b.id}
        searchPlaceholder="Search backups..."
        searchFilter={(b, q) => b.serviceName.toLowerCase().includes(q) || b.customerName.toLowerCase().includes(q)}
        filterOptions={["Completed", "Failed", "Processing"]}
        filterFn={(b, v) => b.status === v}
        columns={[
          { key: "id", header: "Backup ID", render: (b) => <span className="font-mono font-medium">{b.id}</span> },
          { key: "customerName", header: "Customer", render: (b) => <span>{b.customerName}</span> },
          { key: "serviceName", header: "Service", render: (b) => <span>{b.serviceName}</span> },
          { key: "backupType", header: "Type", render: (b) => <span>{b.backupType}</span> },
          { key: "sizeGb", header: "Size", render: (b) => <span>{b.sizeGb} GB</span> },
          { key: "retentionDate", header: "Retention", render: (b) => <span className="text-[#666666]">{b.retentionDate}</span> },
          { key: "status", header: "Status", render: (b) => <AdminBadge status={b.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (b) => (
              <button type="button" onClick={() => setConfirmBkp(b)} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                Restore
              </button>
            ),
          },
        ]}
      />
      <AdminConfirmDialog
        open={Boolean(confirmBkp)}
        title={`Restore Backup ${confirmBkp?.id ?? ""}?`}
        description={`Restoring ${confirmBkp?.serviceName ?? ""} overwrites current customer data and generates an audit log entry.`}
        confirmLabel="Confirm Restore"
        destructive
        onCancel={() => setConfirmBkp(null)}
        onConfirm={async () => {
          const target = confirmBkp;
          setConfirmBkp(null);
          if (!target) return;
          await runAction({ action: "backup.restore", backupId: target.id });
        }}
      />
    </div>
  );
}
