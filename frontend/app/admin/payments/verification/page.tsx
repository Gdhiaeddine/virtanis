"use client";

import React, { useState } from "react";
import { CheckCircle2, FileCheck2, XCircle } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { usePermissions } from "../../_components/usePermissions";
import {
  AdminBadge,
  AdminConfirmDialog,
  AdminLoadingState,
  AdminPageHeader,
} from "../../_components/ui";
import type { PaymentVerificationItem } from "@/lib/admin-types";

export default function AdminPaymentVerificationPage() {
  const { data, loading, runAction } = useAdmin();
  const { can } = usePermissions();
  const [confirmApprove, setConfirmApprove] = useState<PaymentVerificationItem | null>(null);
  const [confirmReject, setConfirmReject] = useState<PaymentVerificationItem | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const canApprovePayment = can("payment.approve");
  const canRejectPayment = can("payment.reject");

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Payment Verification Queue"
        subtitle="Review manual BaridiMob, CCP, and bank transfer receipts before triggering service provisioning."
      />

      <div className="space-y-3">
        {data.verifications.map((v) => (
          <div key={v.id} className="rounded-lg border border-[#EAEAEA] bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-[#111111]" />
                <span className="font-mono font-semibold">{v.id}</span>
                <AdminBadge status={v.status} />
                <span className="text-[#666666]">• {v.submittedAt}</span>
              </div>
              <p className="text-sm font-medium text-[#111111]">
                {v.customerName} — {v.amountDzd.toLocaleString("en-US")} DA ({v.paymentMethod})
              </p>
              <p className="text-[#666666]">
                Order: <span className="font-mono">{v.orderId}</span> • Reference: <span className="font-mono">{v.reference}</span> • Receipt: <span className="font-mono">{v.receiptFile}</span>
              </p>
              {v.reviewedAt && (
                <p className="text-[10px] text-[#777777] mt-1">
                  Reviewed by <span className="font-medium">{v.reviewedByName ?? v.reviewedBy}</span>{" "}
                  at {v.reviewedAt}{" "}
                  {v.reviewNotes && (
                    <>
                      • <span className="font-medium">Notes:</span> {v.reviewNotes}
                    </>
                  )}
                </p>
              )}
            </div>

            {v.status === "Pending" && (
              <div className="flex items-center gap-2">
                {canApprovePayment && (
                  <button
                    type="button"
                    onClick={() => {
                      setReviewNotes("");
                      setConfirmApprove(v);
                    }}
                    className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Approve &amp; Provision
                  </button>
                )}
                {canRejectPayment && (
                  <button
                    type="button"
                    onClick={() => {
                      setReviewNotes("");
                      setConfirmReject(v);
                    }}
                    className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded border border-red-200 bg-red-50 text-[#dc2626] text-xs font-medium cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <AdminConfirmDialog
        open={Boolean(confirmApprove)}
        title={`Approve Payment ${confirmApprove?.reference ?? ""}?`}
        description={`Approving ${confirmApprove?.amountDzd.toLocaleString("en-US") ?? ""} DA will mark the invoice Paid and immediately provision order ${confirmApprove?.orderId ?? ""}.`}
        confirmLabel="Approve &amp; Provision"
        onCancel={() => setConfirmApprove(null)}
        onConfirm={async () => {
          const target = confirmApprove;
          setConfirmApprove(null);
          if (!target) return;
          await runAction({
            action: "payment.approve",
            verificationId: target.id,
            reviewNotes: reviewNotes || undefined,
          });
          setReviewNotes("");
        }}
      >
        <div className="space-y-2">
          <label className="block text-[11px] font-medium text-[#666666] mb-1">
            Review Notes (optional)
          </label>
          <textarea
            value={reviewNotes}
            onChange={(e) => setReviewNotes(e.target.value)}
            rows={2}
            placeholder="Add notes about this approval decision..."
            className="w-full h-10 px-2.5 rounded border border-[#EAEAEA] text-xs"
          />
        </div>
      </AdminConfirmDialog>

      <AdminConfirmDialog
        open={Boolean(confirmReject)}
        title={`Reject Payment ${confirmReject?.reference ?? ""}?`}
        description={`Rejecting this ${confirmReject?.amountDzd.toLocaleString("en-US") ?? ""} DA receipt for order ${confirmReject?.orderId ?? ""} marks the verification as failed and notifies the customer.`}
        confirmLabel="Reject Payment"
        destructive
        onCancel={() => setConfirmReject(null)}
        onConfirm={async () => {
          const target = confirmReject;
          setConfirmReject(null);
          if (!target) return;
          await runAction({
            action: "payment.reject",
            verificationId: target.id,
            reviewNotes: reviewNotes || undefined,
          });
          setReviewNotes("");
        }}
      >
        <div className="space-y-2">
          <label className="block text-[11px] font-medium text-[#666666] mb-1">
            Review Notes (optional)
          </label>
          <textarea
            value={reviewNotes}
            onChange={(e) => setReviewNotes(e.target.value)}
            rows={2}
            placeholder="Add notes about this rejection decision..."
            className="w-full h-10 px-2.5 rounded border border-[#EAEAEA] text-xs"
          />
        </div>
      </AdminConfirmDialog>
    </div>
  );
}
