"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminOrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, runAction } = useAdmin();

  if (loading) return <AdminLoadingState />;
  const order = data?.orders.find((o) => o.orderId === params.id);
  if (!data || !order) {
    return <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center text-sm text-[#666666]">Order not found.</div>;
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <Link href="/admin/orders" className="inline-flex items-center gap-1.5 text-xs text-[#666666] hover:text-[#111111]">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Orders
      </Link>

      <AdminPageHeader
        title={`Order ${order.orderId}`}
        subtitle={`${order.customerName} • Created ${order.createdAt}`}
        actions={
          <div className="flex items-center gap-2">
            <AdminBadge status={order.paymentStatus} />
            <AdminBadge status={order.provisioningStatus} />
            {order.paymentStatus === "Paid" && order.provisioningStatus !== "Completed" && (
              <button
                type="button"
                onClick={() => runAction({ action: "order.retryProvision", orderId: order.orderId })}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded bg-[#111111] text-white text-xs cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Retry Provisioning
              </button>
            )}
          </div>
        }
      />

      <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-4">
        <dl className="divide-y divide-[#EAEAEA]">
          <div className="py-2 flex justify-between"><dt className="text-[#666666]">Product</dt><dd className="font-medium">{order.product}</dd></div>
          <div className="py-2 flex justify-between"><dt className="text-[#666666]">Domain</dt><dd className="font-mono">{order.domain}</dd></div>
          <div className="py-2 flex justify-between"><dt className="text-[#666666]">Amount</dt><dd className="font-semibold">{order.amountDzd.toLocaleString("en-US")} DA</dd></div>
          <div className="py-2 flex justify-between"><dt className="text-[#666666]">Payment Method</dt><dd>{order.paymentMethod}</dd></div>
          <div className="py-2 flex justify-between"><dt className="text-[#666666]">Provider Response</dt><dd className="font-mono">{order.providerResponse}</dd></div>
          <div className="py-2 flex justify-between"><dt className="text-[#666666]">Internal Notes</dt><dd>{order.internalNotes}</dd></div>
        </dl>
      </div>
    </div>
  );
}
