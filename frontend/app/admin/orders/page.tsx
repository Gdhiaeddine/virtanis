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
        filterOptions={[
          "Pending_Payment",
          "Payment_Review",
          "Paid",
          "Provisioning",
          "Completed",
          "Provisioning_Failed",
          "Active",
          "Suspended",
          "Expired",
          "Cancelled",
          "Payment_Failed",
          "Refund_Pending",
          "Refunded",
        ]}
        filterFn={(o, v) => o.status === v}
        exportFileName="virtanis-orders"
        columns={[
          { key: "orderId", header: "Order ID", sortValue: (o) => o.orderId, render: (o) => <Link href={`/admin/orders/${o.orderId}`} className="font-mono font-semibold hover:text-[#dc2626]">{o.orderId}</Link> },
          { key: "customerName", header: "Customer", sortValue: (o) => o.customerName, render: (o) => <span>{o.customerName}</span> },
          { key: "product", header: "Product", sortValue: (o) => o.product, render: (o) => <span>{o.product}</span> },
          { key: "amountDzd", header: "Amount", sortValue: (o) => o.amountDzd, render: (o) => <span className="font-medium">{o.amountDzd.toLocaleString("en-US")} DA</span> },
          { key: "paymentMethod", header: "Method", sortValue: (o) => o.paymentMethod, render: (o) => <span>{o.paymentMethod}</span> },
          { key: "status", header: "Status", sortValue: (o) => o.status, render: (o) => <AdminBadge status={o.status} /> },
          { key: "paymentStatus", header: "Payment", sortValue: (o) => o.paymentStatus, render: (o) => <AdminBadge status={o.paymentStatus} /> },
          { key: "provisioningStatus", header: "Provisioning", sortValue: (o) => o.provisioningStatus, render: (o) => <AdminBadge status={o.provisioningStatus} /> },
          { key: "createdAt", header: "Created", sortValue: (o) => o.createdAt, render: (o) => <span className="text-[#666666]">{o.createdAt}</span> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (o) => (
              <div className="inline-flex gap-2">
                <Link href={`/admin/orders/${o.orderId}`} className="text-xs font-medium hover:underline">View</Link>
                {o.status === "Payment_Review" && (
                  <>
                    <button type="button" onClick={() => void runAction({ action: "order.approvePayment", orderId: o.orderId })} className="text-xs text-[#059669] hover:underline cursor-pointer">
                      Approve Payment
                    </button>
                    <button type="button" onClick={() => void runAction({ action: "order.rejectPayment", orderId: o.orderId })} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                      Reject
                    </button>
                  </>
                )}
                {o.status === "Paid" && (
                  <>
                    <button type="button" onClick={() => void runAction({ action: "order.startProvisioning", orderId: o.orderId })} className="text-xs text-[#2563eb] hover:underline cursor-pointer">
                      Start Provisioning
                    </button>
                    <button type="button" onClick={() => void runAction({ action: "order.cancel", orderId: o.orderId })} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                      Cancel
                    </button>
                    <button type="button" onClick={() => void runAction({ action: "order.requestRefund", orderId: o.orderId })} className="text-xs text-[#7c3aed] hover:underline cursor-pointer">
                      Request Refund
                    </button>
                  </>
                )}
                {o.status === "Provisioning" && (
                  <>
                    <button type="button" onClick={() => void runAction({ action: "order.completeProvisioning", orderId: o.orderId })} className="text-xs text-[#059669] hover:underline cursor-pointer">
                      Complete
                    </button>
                    <button type="button" onClick={() => void runAction({ action: "order.failProvisioning", orderId: o.orderId })} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                      Fail Provisioning
                    </button>
                    <button type="button" onClick={() => void runAction({ action: "order.cancel", orderId: o.orderId })} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                      Cancel
                    </button>
                  </>
                )}
                {o.status === "Active" && (
                  <>
                    <button type="button" onClick={() => void runAction({ action: "order.suspend", orderId: o.orderId })} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                      Suspend
                    </button>
                    <button type="button" onClick={() => void runAction({ action: "order.expire", orderId: o.orderId })} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                      Expire
                    </button>
                    <button type="button" onClick={() => void runAction({ action: "order.requestRefund", orderId: o.orderId })} className="text-xs text-[#7c3aed] hover:underline cursor-pointer">
                      Request Refund
                    </button>
                  </>
                )}
                {o.status === "Suspended" && (
                  <>
                    <button type="button" onClick={() => void runAction({ action: "order.unsuspend", orderId: o.orderId })} className="text-xs text-[#059669] hover:underline cursor-pointer">
                      Unsuspend
                    </button>
                    <button type="button" onClick={() => void runAction({ action: "order.expire", orderId: o.orderId })} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                      Expire
                    </button>
                  </>
                )}
                {o.status === "Refund_Pending" && (
                  <>
                    <button type="button" onClick={() => void runAction({ action: "order.processRefund", orderId: o.orderId })} className="text-xs text-[#7c3aed] hover:underline cursor-pointer">
                      Process Refund
                    </button>
                    <button type="button" onClick={() => void runAction({ action: "order.reverseRefund", orderId: o.orderId })} className="text-xs text-[#059669] hover:underline cursor-pointer">
                      Reverse Refund
                    </button>
                  </>
                )}
                {o.paymentStatus === "Paid" && o.provisioningStatus === "Failed" && o.status !== "Provisioning_Failed" && (
                  <button type="button" onClick={() => setConfirmRetry(o)} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                    Retry Provisioning
                  </button>
                )}
                {!o.status || o.status === "Pending_Payment" || o.status === "Payment_Failed" || o.status === "Cancelled" || o.status === "Refunded" || o.status === "Expired" || o.status === "Provisioning_Failed" ? null : null}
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
