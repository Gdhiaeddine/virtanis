"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CreditCard, Printer } from "lucide-react";
import { usePortal } from "../../_components/PortalContext";
import {
  DashboardLoadingState,
  PageHeader,
  StatusBadge,
} from "../../_components/ui";

export default function InvoiceDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, runAction } = usePortal();
  const [method, setMethod] = useState<
    "CIB" | "Edahabia" | "Bank Transfer" | "BaridiMob"
  >("CIB");
  const [reference, setReference] = useState("");

  if (loading) return <DashboardLoadingState />;
  const inv = data?.invoices.find((i) => i.id === params.id);

  if (!data || !inv) {
    return (
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center space-y-3">
        <p className="text-sm text-[#666666]">Invoice not found.</p>
        <Link
          href="/dashboard/invoices"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#111111]"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Invoices
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/invoices"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#666666] hover:text-[#111111]"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Invoices
      </Link>

      <PageHeader
        title={`Invoice ${inv.invoiceNumber}`}
        subtitle={`Issued ${inv.issueDate} • Due ${inv.dueDate}`}
        showDemoBadge={inv.isDemo}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={inv.status} />
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#EAEAEA] bg-white text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </button>
          </div>
        }
      />

      <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 sm:p-8 space-y-8 max-w-4xl">
        {/* Business & Customer Header */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-6 border-b border-[#EAEAEA]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#888888]">
              From
            </p>
            <p className="text-base font-bold text-[#111111] mt-1">
              VIRTANIS HOSTING SARL
            </p>
            <p className="text-xs text-[#666666] mt-1">
              Algiers, Algeria • https://virtanis.net
              <br />
              billing@virtanis.net • +213 560 84 83 22
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#888888]">
              Bill To
            </p>
            <p className="text-base font-semibold text-[#111111] mt-1">
              {data.user.companyName || data.user.fullName}
            </p>
            <p className="text-xs text-[#666666] mt-1">
              {data.user.fullName} ({data.user.email})
              <br />
              {data.user.address ? `${data.user.address}, ` : ""}
              {data.user.city} {data.user.country}
              {data.user.nifOrTaxId ? ` • NIF: ${data.user.nifOrTaxId}` : ""}
            </p>
          </div>
        </div>

        {/* Line Items */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                <th className="py-2.5">Description</th>
                <th className="py-2.5 text-right">Qty</th>
                <th className="py-2.5 text-right">Unit Price</th>
                <th className="py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {inv.items.map((item, idx) => (
                <tr key={idx}>
                  <td className="py-3 text-[#111111]">{item.label}</td>
                  <td className="py-3 text-right">{item.qty}</td>
                  <td className="py-3 text-right">
                    {item.unitPriceDzd.toLocaleString("en-US")} DA
                  </td>
                  <td className="py-3 text-right font-medium">
                    {(item.qty * item.unitPriceDzd).toLocaleString("en-US")} DA
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="flex justify-end pt-4 border-t border-[#EAEAEA]">
          <div className="w-full max-w-xs space-y-2 text-sm">
            <div className="flex justify-between text-[#666666]">
              <span>Subtotal</span>
              <span>{inv.subtotalDzd.toLocaleString("en-US")} DA</span>
            </div>
            <div className="flex justify-between text-[#666666]">
              <span>Taxes (VAT)</span>
              <span>{inv.taxDzd.toLocaleString("en-US")} DA</span>
            </div>
            <div className="flex justify-between text-base font-bold text-[#111111] pt-2 border-t border-[#EAEAEA]">
              <span>Total Due (DZD)</span>
              <span>{inv.totalDzd.toLocaleString("en-US")} DA</span>
            </div>
          </div>
        </div>

        {/* Pay Now Section if Unpaid/Overdue */}
        {(inv.status === "Unpaid" || inv.status === "Overdue") && (
          <div className="pt-6 border-t border-[#EAEAEA] space-y-4">
            <h3 className="text-sm font-semibold text-[#111111] flex items-center gap-2">
              <CreditCard className="w-4 h-4" /> Pay Invoice Now
            </h3>
            <div className="flex flex-col sm:flex-row gap-3 items-end">
              <div className="flex-1 w-full">
                <label className="block text-xs font-medium text-[#666666] mb-1">
                  Payment Method
                </label>
                <select
                  value={method}
                  onChange={(e) =>
                    setMethod(
                      e.target.value as
                        | "CIB"
                        | "Edahabia"
                        | "Bank Transfer"
                        | "BaridiMob"
                    )
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm bg-white"
                >
                  <option value="CIB">CIB Card (Chargily)</option>
                  <option value="Edahabia">Edahabia Card (Chargily)</option>
                  <option value="BaridiMob">BaridiMob</option>
                  <option value="Bank Transfer">Bank Transfer (CPA / BADR)</option>
                </select>
              </div>
              <div className="flex-1 w-full">
                <label className="block text-xs font-medium text-[#666666] mb-1">
                  Transfer Reference (Optional)
                </label>
                <input
                  type="text"
                  placeholder="REC-2026-884"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  runAction({
                    action: "invoice.pay",
                    invoiceId: inv.id,
                    method,
                    reference,
                  })
                }
                className="h-9 px-5 rounded-lg bg-[#dc2626] text-white text-xs font-semibold hover:bg-[#b91c1c] cursor-pointer whitespace-nowrap"
              >
                Pay {inv.totalDzd.toLocaleString("en-US")} DA
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
