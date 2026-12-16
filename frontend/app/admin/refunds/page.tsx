"use client";

import React from "react";
import { useAdmin } from "../_components/AdminContext";
import { usePermissions } from "../_components/usePermissions";
import { AdminBadge, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../_components/ui";
import type { RefundRequest } from "@/lib/admin-types";

export default function AdminRefundsPage() {
  const { data, loading, runAction } = useAdmin();
  const { can } = usePermissions();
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
                  <button type="button" onClick={() => runAction({ action: "refund.process", refundId: r.id, status: "Approved" })} className="text-xs text-emerald-700 hover:underline cursor-pointer">Approve</button>
                  <button type="button" onClick={() => runAction({ action: "refund.process", refundId: r.id, status: "Rejected" })} className="text-xs text-[#dc2626] hover:underline cursor-pointer">Reject</button>
                </div>
              ) : (
                <span className="text-[11px] text-[#777777]">Reviewed</span>
              ),
          },
        ]}
      />
    </div>
  );
}
