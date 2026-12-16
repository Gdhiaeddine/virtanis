"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminConfirmDialog, AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminInvoiceDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, runAction } = useAdmin();
  const [evidence, setEvidence] = useState("");
  const [confirmMarkPaid, setConfirmMarkPaid] = useState(false);

  if (loading) return <AdminLoadingState />;
  const inv = data?.invoices.find((i) => i.id === params.id);
  if (!data || !inv) {
    return <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center text-sm text-[#666666]">Invoice not found.</div>;
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <Link href="/admin/invoices" className="inline-flex items-center gap-1.5 text-xs text-[#666666] hover:text-[#111111]">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Invoices
      </Link>

      <AdminPageHeader
        title={`Invoice ${inv.invoiceNumber}`}
        subtitle={`${inv.customerName} • Issued ${inv.issueDate} • Due ${inv.dueDate}`}
        actions={
          <div className="flex items-center gap-2">
            <AdminBadge status={inv.status} />
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 h-8 px-3 rounded border border-[#EAEAEA] bg-white text-xs cursor-pointer">
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        }
      />

      <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-5 text-xs">
        <div className="flex justify-between pb-4 border-b border-[#EAEAEA]">
          <div>
            <p className="font-bold text-sm">VIRTANIS HOSTING SARL</p>
            <p className="text-[#666666]">Algiers, Algeria • billing@virtanis.net</p>
          </div>
          <div className="text-right">
            <p className="font-semibold text-sm">{inv.customerName}</p>
            <p className="text-[#666666]">{inv.customerId}</p>
          </div>
        </div>

        <div className="space-y-2">
          <p><strong>Description:</strong> {inv.description}</p>
          <p><strong>Subtotal:</strong> {inv.subtotalDzd.toLocaleString("en-US")} DA</p>
          <p><strong>Total (DZD):</strong> <span className="text-sm font-bold">{inv.amountDzd.toLocaleString("en-US")} DA</span></p>
          {inv.paymentEvidence && <p><strong>Payment Evidence:</strong> {inv.paymentEvidence}</p>}
        </div>

        {inv.status !== "Paid" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmMarkPaid(true);
            }}
            className="pt-4 border-t border-[#EAEAEA] flex flex-col sm:flex-row gap-2"
          >
            <input
              required
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="Authorized payment evidence (e.g. Bank Ref #88412)"
              className="flex-1 h-8 px-3 rounded border border-[#EAEAEA]"
            />
            <button type="submit" className="h-8 px-4 rounded bg-[#111111] text-white font-medium cursor-pointer">
              Mark as Paid
            </button>
          </form>
        )}
      </div>

      <AdminConfirmDialog
        open={confirmMarkPaid}
        title={`Mark Invoice ${inv.invoiceNumber} as Paid?`}
        description={`This records a manual payment of ${inv.amountDzd.toLocaleString("en-US")} DA with evidence "${evidence}" and bypasses payment verification. This action is audit-logged and cannot be undone.`}
        confirmLabel="Mark as Paid"
        destructive
        onCancel={() => setConfirmMarkPaid(false)}
        onConfirm={async () => {
          setConfirmMarkPaid(false);
          await runAction({ action: "invoice.markPaid", invoiceId: inv.id, evidence });
        }}
      />
    </div>
  );
}
