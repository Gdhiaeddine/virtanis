"use client";

import React from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { usePortal } from "../_components/PortalContext";
import {
  DashboardLoadingState,
  DataTable,
  PageHeader,
  StatusBadge,
} from "../_components/ui";
import type { InvoiceRecord } from "@/lib/portal-types";

export default function InvoicesPage() {
  const { data, loading, showToast } = usePortal();

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices"
        subtitle="View billing statements, download PDF invoices, and settle unpaid balances in DZD."
        showDemoBadge={data.invoices.some((i) => i.isDemo)}
      />

      <DataTable<InvoiceRecord>
        rows={data.invoices}
        rowKey={(i) => i.id}
        searchPlaceholder="Search by invoice number or description..."
        searchFilter={(i, q) =>
          i.invoiceNumber.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q)
        }
        filterOptions={["Paid", "Unpaid", "Overdue", "Cancelled", "Refunded"]}
        filterFn={(i, v) => i.status === v}
        columns={[
          {
            key: "invoiceNumber",
            header: "Invoice Number",
            sortValue: (i) => i.invoiceNumber,
            render: (i) => (
              <Link
                href={`/dashboard/invoices/${i.id}`}
                className="font-mono text-xs font-semibold text-[#111111] hover:text-[#dc2626]"
              >
                {i.invoiceNumber}
              </Link>
            ),
          },
          {
            key: "issueDate",
            header: "Issue Date",
            sortValue: (i) => i.issueDate,
            render: (i) => (
              <span className="text-xs text-[#666666]">{i.issueDate}</span>
            ),
          },
          {
            key: "dueDate",
            header: "Due Date",
            render: (i) => (
              <span className="text-xs text-[#666666]">{i.dueDate}</span>
            ),
          },
          {
            key: "description",
            header: "Description",
            render: (i) => (
              <span className="text-xs text-[#111111] max-w-xs truncate block">
                {i.description}
              </span>
            ),
          },
          {
            key: "totalDzd",
            header: "Amount (DZD)",
            sortValue: (i) => i.totalDzd,
            render: (i) => (
              <span className="font-medium whitespace-nowrap">
                {i.totalDzd.toLocaleString("en-US")} DA
              </span>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (i) => <StatusBadge status={i.status} />,
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (i) => (
              <div className="inline-flex items-center gap-2">
                <Link
                  href={`/dashboard/invoices/${i.id}`}
                  className="h-8 px-2.5 rounded-md border border-[#EAEAEA] text-xs font-medium inline-flex items-center hover:bg-[#FAFAFA]"
                >
                  View
                </Link>
                <button
                  type="button"
                  onClick={() =>
                    showToast(`Downloaded ${i.invoiceNumber}.pdf`)
                  }
                  className="h-8 px-2.5 rounded-md border border-[#EAEAEA] text-xs font-medium inline-flex items-center gap-1 hover:bg-[#FAFAFA] cursor-pointer"
                >
                  <Download className="w-3 h-3" /> PDF
                </button>
                {(i.status === "Unpaid" || i.status === "Overdue") && (
                  <Link
                    href={`/dashboard/invoices/${i.id}`}
                    className="h-8 px-2.5 rounded-md bg-[#dc2626] text-white text-xs font-medium inline-flex items-center hover:bg-[#b91c1c]"
                  >
                    Pay Now
                  </Link>
                )}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
