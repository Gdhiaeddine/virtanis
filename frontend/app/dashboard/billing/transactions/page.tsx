"use client";

import React from "react";
import { Download } from "lucide-react";
import { usePortal } from "../../_components/PortalContext";
import { API_BASE } from "@/lib/api-client";
import {
  DashboardLoadingState,
  DataTable,
  PageHeader,
  StatusBadge,
} from "../../_components/ui";
import type { TransactionRecord } from "@/lib/portal-types";

export default function TransactionsPage() {
  const { data, loading, showToast } = usePortal();

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions"
        subtitle="Complete ledger of DZD payment transactions and downloadable receipts."
        showDemoBadge={data.transactions.some((t) => t.isDemo)}
      />

      <DataTable<TransactionRecord>
        rows={data.transactions}
        rowKey={(t) => t.id}
        searchPlaceholder="Search by transaction ID, invoice, or reference..."
        searchFilter={(t, q) =>
          t.id.toLowerCase().includes(q) ||
          t.invoiceNumber.toLowerCase().includes(q) ||
          t.reference.toLowerCase().includes(q)
        }
        filterOptions={["Succeeded", "Pending", "Failed"]}
        filterFn={(t, v) => t.status === v}
        columns={[
          {
            key: "id",
            header: "Transaction ID",
            render: (t) => (
              <span className="font-mono text-xs font-medium">{t.id}</span>
            ),
          },
          {
            key: "date",
            header: "Date",
            sortValue: (t) => t.date,
            render: (t) => (
              <span className="text-xs text-[#666666]">{t.date}</span>
            ),
          },
          {
            key: "invoiceNumber",
            header: "Invoice",
            render: (t) => (
              <span className="font-mono text-xs">{t.invoiceNumber}</span>
            ),
          },
          {
            key: "paymentMethod",
            header: "Payment Method",
            render: (t) => <span className="text-xs">{t.paymentMethod}</span>,
          },
          {
            key: "amountDzd",
            header: "Amount",
            sortValue: (t) => t.amountDzd,
            render: (t) => (
              <span className="font-medium whitespace-nowrap">
                {t.amountDzd.toLocaleString("en-US")} DA
              </span>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (t) => <StatusBadge status={t.status} />,
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (t) => (
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    showToast(
                      `Ref ${t.reference} • ${t.amountDzd.toLocaleString("en-US")} DA via ${t.paymentMethod}`
                    )
                  }
                  className="text-xs text-[#666666] hover:text-[#111111] cursor-pointer"
                >
                  Details
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await fetch(
                        `${API_BASE}/api/invoices/${encodeURIComponent(t.invoiceNumber)}/pdf`,
                        { method: "GET", credentials: "include" }
                      );
                      if (!res.ok) throw new Error("Receipt PDF unavailable");
                      const blob = await res.blob();
                      const url = window.URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `receipt-${t.invoiceNumber}.pdf`;
                      document.body.appendChild(a);
                      a.click();
                      window.URL.revokeObjectURL(url);
                      document.body.removeChild(a);
                    } catch (err) {
                      showToast(
                        err instanceof Error
                          ? err.message
                          : "Receipt download failed",
                        "error"
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-[#EAEAEA] text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
                >
                  <Download className="w-3 h-3" /> Receipt
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
