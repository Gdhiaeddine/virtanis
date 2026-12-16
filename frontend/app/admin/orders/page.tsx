"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import { usePermissions } from "../_components/usePermissions";
import { AdminBadge, AdminConfirmDialog, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../_components/ui";
import type { AdminOrder } from "@/lib/admin-types";

export default function AdminOrdersPage() {
  const { data, loading, runAction } = useAdmin();
  const { can } = usePermissions();
  const [showCreate, setShowCreate] = useState(false);
  const [customerId, setCustomerId] = useState("CUST-1001");
  const [product, setProduct] = useState("V-Business Hosting");
  const [domain, setDomain] = useState("");
  const [amountDzd, setAmountDzd] = useState(7000);
  const [confirmRetry, setConfirmRetry] = useState<AdminOrder | null>(null);

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const canCreateOrder = can("order.create");
  const canRetryProvision = can("order.retryProvision");

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Orders Management"
        subtitle="Track customer orders with separate payment and provisioning statuses."
        actions={
          canCreateOrder && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#111111] text-white text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#ef4444]" /> Create Manual Order
            </button>
          )
        }
      />

      {canCreateOrder && showCreate && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await runAction({ action: "order.create", customerId, product, domain, amountDzd });
            if (ok) {
              setDomain("");
              setShowCreate(false);
            }
          }}
          className="rounded-lg border border-[#EAEAEA] bg-white p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Customer</label>
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs bg-white">
              {data.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Product</label>
            <input required value={product} onChange={(e) => setProduct(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Domain</label>
            <input required value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="client.dz" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Amount (DZD)</label>
            <input type="number" required value={amountDzd} onChange={(e) => setAmountDzd(Number(e.target.value))} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <button type="submit" className="h-8 px-4 rounded bg-[#111111] text-white text-xs font-medium cursor-pointer">Save Order</button>
        </form>
      )}

      <AdminDataTable<AdminOrder>
        rows={data.orders}
        rowKey={(o) => o.orderId}
        searchPlaceholder="Search orders..."
        searchFilter={(o, q) => o.orderId.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q) || o.domain.toLowerCase().includes(q)}
        filterOptions={["Completed", "Queued", "Processing", "Failed"]}
        filterFn={(o, v) => o.provisioningStatus === v}
        exportFileName="virtanis-orders"
        columns={[
          { key: "orderId", header: "Order ID", render: (o) => <Link href={`/admin/orders/${o.orderId}`} className="font-mono font-semibold hover:text-[#dc2626]">{o.orderId}</Link> },
          { key: "customerName", header: "Customer", render: (o) => <span>{o.customerName}</span> },
          { key: "product", header: "Product", render: (o) => <span>{o.product}</span> },
          { key: "amountDzd", header: "Amount", sortValue: (o) => o.amountDzd, render: (o) => <span className="font-medium">{o.amountDzd.toLocaleString("en-US")} DA</span> },
          { key: "paymentMethod", header: "Method", render: (o) => <span>{o.paymentMethod}</span> },
          { key: "paymentStatus", header: "Payment", render: (o) => <AdminBadge status={o.paymentStatus} /> },
          { key: "provisioningStatus", header: "Provisioning", render: (o) => <AdminBadge status={o.provisioningStatus} /> },
          { key: "createdAt", header: "Created", render: (o) => <span className="text-[#666666]">{o.createdAt}</span> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (o) => (
              <div className="inline-flex gap-2">
                <Link href={`/admin/orders/${o.orderId}`} className="text-xs font-medium hover:underline">View</Link>
                {canRetryProvision && o.provisioningStatus === "Failed" && o.paymentStatus === "Paid" && (
                  <button type="button" onClick={() => setConfirmRetry(o)} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                    Retry
                  </button>
                )}
              </div>
            ),
          },
        ]}
      />

      <AdminConfirmDialog
        open={Boolean(confirmRetry)}
        title={`Retry Provisioning for ${confirmRetry?.orderId ?? ""}?`}
        description={`This re-runs service provisioning for ${confirmRetry?.domain ?? "the order"}. If the provider already created resources, retrying may create duplicates or overwrite existing state.`}
        confirmLabel="Retry Provisioning"
        destructive
        onCancel={() => setConfirmRetry(null)}
        onConfirm={async () => {
          const target = confirmRetry;
          setConfirmRetry(null);
          if (!target) return;
          await runAction({ action: "order.retryProvision", orderId: target.orderId });
        }}
      />
    </div>
  );
}
