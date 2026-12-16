"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import { usePermissions } from "../_components/usePermissions";
import { AdminBadge, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../_components/ui";
import type { AdminInvoice } from "@/lib/admin-types";

export default function AdminInvoicesPage() {
  const { data, loading, runAction } = useAdmin();
  const { can } = usePermissions();
  const [showCreate, setShowCreate] = useState(false);
  const [customerId, setCustomerId] = useState("CUST-1001");
  const [description, setDescription] = useState("");
  const [amountDzd, setAmountDzd] = useState(4000);

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const canCreateInvoice = can("invoice.create");
  const canMarkPaid = can("invoice.markPaid");

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Invoices Management"
        subtitle="Manage customer invoices in DZD. All invoice edits and payment overrides are audit-logged."
        actions={
          canCreateInvoice && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#111111] text-white text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#ef4444]" /> Create Invoice
            </button>
          )
        }
      />

      {canCreateInvoice && showCreate && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await runAction({ action: "invoice.create", customerId, description, amountDzd });
            if (ok) {
              setDescription("");
              setShowCreate(false);
            }
          }}
          className="rounded-lg border border-[#EAEAEA] bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Customer</label>
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs bg-white">
              {data.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Description</label>
            <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Custom Migration Service" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Amount (DZD)</label>
            <input type="number" required value={amountDzd} onChange={(e) => setAmountDzd(Number(e.target.value))} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <button type="submit" className="h-8 px-4 rounded bg-[#111111] text-white text-xs font-medium cursor-pointer">Issue Invoice</button>
        </form>
      )}

      <AdminDataTable<AdminInvoice>
        rows={data.invoices}
        rowKey={(i) => i.id}
        searchPlaceholder="Search invoices..."
        searchFilter={(i, q) => i.invoiceNumber.toLowerCase().includes(q) || i.customerName.toLowerCase().includes(q)}
        filterOptions={["Paid", "Unpaid", "Overdue", "Cancelled"]}
        filterFn={(i, v) => i.status === v}
        exportFileName="virtanis-invoices"
        columns={[
          { key: "invoiceNumber", header: "Invoice #", render: (i) => <Link href={`/admin/invoices/${i.id}`} className="font-mono font-semibold hover:text-[#dc2626]">{i.invoiceNumber}</Link> },
          { key: "customerName", header: "Customer", render: (i) => <span>{i.customerName}</span> },
          { key: "description", header: "Description", render: (i) => <span className="max-w-xs truncate block">{i.description}</span> },
          { key: "issueDate", header: "Issued", render: (i) => <span className="text-[#666666]">{i.issueDate}</span> },
          { key: "dueDate", header: "Due", render: (i) => <span>{i.dueDate}</span> },
          { key: "amountDzd", header: "Amount", sortValue: (i) => i.amountDzd, render: (i) => <span className="font-medium">{i.amountDzd.toLocaleString("en-US")} DA</span> },
          { key: "status", header: "Status", render: (i) => <AdminBadge status={i.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (i) => (
              <Link href={`/admin/invoices/${i.id}`} className="text-xs font-medium hover:underline">
                View
              </Link>
            ),
          },
        ]}
      />
    </div>
  );
}
