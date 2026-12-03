"use client";

import React from "react";
import { useAdmin } from "../_components/AdminContext";
import { AdminBadge, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../_components/ui";
import type { AdminTransaction } from "@/lib/admin-types";

export default function AdminTransactionsPage() {
  const { data, loading } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Transactions" subtitle="Financial settlement ledger across Chargily CIB, Edahabia, BaridiMob, and Bank Transfers." />
      <AdminDataTable<AdminTransaction>
        rows={data.transactions}
        rowKey={(t) => t.id}
        searchPlaceholder="Search transactions..."
        searchFilter={(t, q) => t.id.toLowerCase().includes(q) || t.customerName.toLowerCase().includes(q) || t.reference.toLowerCase().includes(q)}
        filterOptions={["Paid", "Pending", "Failed"]}
        filterFn={(t, v) => t.status === v}
        exportFileName="virtanis-transactions"
        columns={[
          { key: "id", header: "Transaction ID", render: (t) => <span className="font-mono font-semibold">{t.id}</span> },
          { key: "customerName", header: "Customer", render: (t) => <span>{t.customerName}</span> },
          { key: "invoiceNumber", header: "Invoice", render: (t) => <span className="font-mono">{t.invoiceNumber}</span> },
          { key: "paymentMethod", header: "Method", render: (t) => <span>{t.paymentMethod}</span> },
          { key: "amountDzd", header: "Amount", sortValue: (t) => t.amountDzd, render: (t) => <span className="font-medium">{t.amountDzd.toLocaleString("en-US")} DA</span> },
          { key: "date", header: "Date", sortValue: (t) => t.date, render: (t) => <span className="text-[#666666]">{t.date}</span> },
          { key: "status", header: "Status", render: (t) => <AdminBadge status={t.status} /> },
        ]}
      />
    </div>
  );
}
