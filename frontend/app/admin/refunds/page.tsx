"use client";

import React, { useState } from "react";
import { useAdmin } from "../_components/AdminContext";
import { usePermissions } from "../_components/usePermissions";
import { AdminBadge, AdminConfirmDialog, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../_components/ui";
import type { RefundRequest } from "@/lib/admin-types";

type PendingRefundAction = {
  refund: RefundRequest;
  status: "Approved" | "Rejected";
};

export default function AdminRefundsPage() {
  const { data, loading, runAction } = useAdmin();
  const { can } = usePermissions();
  const [pendingAction, setPendingAction] = useState<PendingRefundAction | null>(null);
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const canProcessRefund = can("refund.process");

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Refunds" subtitle="Review, approve, or reject customer refund requests with provider reconciliation." />
      <AdminDataTable<RefundRequest>
        rows={data.refunds}
        rowKey={(r) => r.id}
        searchPlaceholder="Search refunds..."
        searchFilter={(r, q) => r.id.toLowerCase().includes(q) || r.customerName.toLowerCase().includes(q)}
        filterOptions={["Pending", "Approved", "Rejected", "Processed"]}
        filterFn={(r, v) => r.status === v}
        columns={[
          { key: "id", header: "Refund ID", render: (r) => <span className="font-mono font-semibold">{r.id}</span> },
          { key: "customerName", header: "Customer", render: (r) => <span>{r.customerName}</span> },
          { key: "transactionId", header: "Transaction", render: (r) => <span className="font-mono">{r.transactionId}</span> },
          { key: "amountDzd", header: "Amount", render: (r) => <span className="font-medium">{r.amountDzd.toLocaleString("en-US")} DA</span> },
          { key: "reason", header: "Reason", render: (r) => <span>{r.reason}</span> },
          { key: "status", header: "Status", render: (r) => <AdminBadge status={r.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (r) =>
              canProcessRefund && r.status === "Pending" ? (
                <div className="inline-flex gap-2">
                  <button type="button" onClick={() => setPendingAction({ refund: r, status: "Approved" })} className="text-xs text-emerald-700 hover:underline cursor-pointer">Approve</button>
                  <button type="button" onClick={() => setPendingAction({ refund: r, status: "Rejected" })} className="text-xs text-[#dc2626] hover:underline cursor-pointer">Reject</button>
                </div>
              ) : (
                <span className="text-[11px] text-[#777777]">Reviewed</span>
              ),
          },
        ]}
      />

      <AdminConfirmDialog
        open={Boolean(pendingAction)}
        title={
          pendingAction?.status === "Approved"
            ? `Approve Refund ${pendingAction.refund.id}?`
            : `Reject Refund ${pendingAction?.refund.id ?? ""}?`
        }
        description={
          pendingAction?.status === "Approved"
            ? `Approving this refund returns ${pendingAction.refund.amountDzd.toLocaleString("en-US")} DA to ${pendingAction.refund.customerName} via the original payment method. This cannot be undone.`
            : `Rejecting this refund closes the request for ${pendingAction?.refund.customerName ?? "the customer"} and no funds will be returned.`
        }
        confirmLabel={pendingAction?.status === "Approved" ? "Approve Refund" : "Reject Refund"}
        destructive={pendingAction?.status === "Rejected"}
        onCancel={() => setPendingAction(null)}
        onConfirm={async () => {
          const action = pendingAction;
          setPendingAction(null);
          if (!action) return;
          await runAction({ action: "refund.process", refundId: action.refund.id, status: action.status });
        }}
      />
    </div>
  );
}
