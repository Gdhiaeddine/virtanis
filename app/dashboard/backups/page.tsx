"use client";

import React, { useState } from "react";
import { Download, RotateCcw } from "lucide-react";
import { usePortal } from "../_components/PortalContext";
import {
  ConfirmDialog,
  DashboardLoadingState,
  DataTable,
  PageHeader,
  StatusBadge,
} from "../_components/ui";
import type { BackupRecord } from "@/lib/portal-types";

export default function BackupsPage() {
  const { data, loading, runAction, showToast } = usePortal();
  const [confirmBackup, setConfirmBackup] = useState<BackupRecord | null>(null);

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Backups"
        subtitle="Centralized recovery points for your shared hosting accounts and VPS snapshots."
        showDemoBadge={data.backups.some((b) => b.isDemo)}
      />

      <DataTable<BackupRecord>
        rows={data.backups}
        rowKey={(b) => b.id}
        searchPlaceholder="Search backups by service or domain..."
        searchFilter={(b, q) =>
          b.serviceName.toLowerCase().includes(q) ||
          b.targetName.toLowerCase().includes(q)
        }
        filterOptions={["Available", "Restoring", "Archived"]}
        filterFn={(b, v) => b.status === v}
        columns={[
          {
            key: "service",
            header: "Associated Service",
            render: (b) => (
              <div>
                <p className="text-sm font-medium text-[#111111]">
                  {b.serviceName}
                </p>
                <p className="text-xs font-mono text-[#666666]">
                  {b.targetName}
                </p>
              </div>
            ),
          },
          {
            key: "createdAt",
            header: "Backup Date",
            sortValue: (b) => b.createdAt,
            render: (b) => (
              <span className="text-xs">{b.createdAt.slice(0, 10)}</span>
            ),
          },
          {
            key: "sizeGb",
            header: "Size",
            render: (b) => <span className="text-xs">{b.sizeGb} GB</span>,
          },
          {
            key: "backupType",
            header: "Type",
            render: (b) => <span className="text-xs">{b.backupType}</span>,
          },
          {
            key: "retentionUntil",
            header: "Retention Date",
            render: (b) => (
              <span className="text-xs text-[#666666]">{b.retentionUntil}</span>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (b) => <StatusBadge status={b.status} />,
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (b) => (
              <div className="inline-flex items-center gap-2">
                {b.downloadSupported && (
                  <button
                    type="button"
                    onClick={() =>
                      showToast(
                        `Preparing encrypted archive download for ${b.targetName} (${b.sizeGb} GB).`
                      )
                    }
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-[#EAEAEA] text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
                  >
                    <Download className="w-3 h-3" /> Download
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmBackup(b)}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Restore
                </button>
              </div>
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={Boolean(confirmBackup)}
        title="Restore Selected Backup?"
        description={`Restoring ${confirmBackup?.targetName ?? "this service"} from ${confirmBackup?.createdAt.slice(0, 10) ?? ""} will overwrite current files or databases.`}
        confirmLabel="Confirm Restore"
        destructive
        onCancel={() => setConfirmBackup(null)}
        onConfirm={async () => {
          const b = confirmBackup;
          setConfirmBackup(null);
          if (!b) return;
          await runAction({ action: "backup.restore", backupId: b.id });
        }}
      />
    </div>
  );
}
