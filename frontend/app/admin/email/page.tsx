"use client";

import React, { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import { AdminBadge, AdminConfirmDialog, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../_components/ui";
import type { AdminEmailService } from "@/lib/admin-types";

export default function AdminEmailPage() {
  const { data, loading, runAction } = useAdmin();
  const [confirmSuspend, setConfirmSuspend] = useState<AdminEmailService | null>(null);
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Email Services"
        subtitle="Monitor domain mailbox quotas, outbound abuse warnings, and service status. Passwords are never exposed."
      />
      <AdminDataTable<AdminEmailService>
        rows={data.emails}
        rowKey={(e) => e.id}
        searchPlaceholder="Search by domain or customer..."
        searchFilter={(e, q) => e.domain.toLowerCase().includes(q) || e.customerName.toLowerCase().includes(q)}
        filterOptions={["Active", "Suspended"]}
        filterFn={(e, v) => e.status === v}
        columns={[
          { key: "customerName", header: "Customer", render: (e) => <span className="font-medium">{e.customerName}</span> },
          {
            key: "domain",
            header: "Domain",
            render: (e) => (
              <div>
                <p className="font-mono font-medium">{e.domain}</p>
                {e.abuseWarning && (
                  <p className="text-[11px] text-amber-700 flex items-center gap-1 mt-0.5">
                    <AlertTriangle className="w-3 h-3" /> {e.abuseWarning}
                  </p>
                )}
              </div>
            ),
          },
          { key: "mailboxCount", header: "Mailboxes", render: (e) => <span>{e.mailboxCount}</span> },
          { key: "storage", header: "Storage Usage", render: (e) => <span>{e.storageUsedGb} / {e.storageLimitGb} GB</span> },
          { key: "provider", header: "Provider", render: (e) => <span className="text-[#666666]">{e.provider}</span> },
          { key: "status", header: "Status", render: (e) => <AdminBadge status={e.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (e) => (
              <button
                type="button"
                onClick={() => {
                  if (e.status === "Active") {
                    setConfirmSuspend(e);
                  } else {
                    void runAction({
                      action: "email.toggleStatus",
                      emailId: e.id,
                      status: "Active",
                    });
                  }
                }}
                className="text-xs text-[#dc2626] hover:underline cursor-pointer"
              >
                {e.status === "Active" ? "Suspend" : "Restore"}
              </button>
            ),
          },
        ]}
      />

      <AdminConfirmDialog
        open={Boolean(confirmSuspend)}
        title={`Suspend Email Service for ${confirmSuspend?.domain ?? "Domain"}?`}
        description={`Suspending this service stops mail delivery for ${confirmSuspend?.mailboxCount ?? 0} mailboxes belonging to ${confirmSuspend?.customerName ?? "the customer"}.`}
        confirmLabel="Suspend Service"
        destructive
        onCancel={() => setConfirmSuspend(null)}
        onConfirm={async () => {
          const target = confirmSuspend;
          setConfirmSuspend(null);
          if (!target) return;
          await runAction({
            action: "email.toggleStatus",
            emailId: target.id,
            status: "Suspended",
          });
        }}
      />
    </div>
  );
}
