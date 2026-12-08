"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Circle } from "lucide-react";
import { usePortal } from "../../_components/PortalContext";
import {
  DashboardLoadingState,
  PageHeader,
  StatusBadge,
} from "../../_components/ui";

export default function OrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading } = usePortal();

  if (loading) return <DashboardLoadingState />;
  const order = data?.orders.find((o) => o.orderId === params.id);

  if (!data || !order) {
    return (
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center space-y-3">
        <p className="text-sm text-[#666666]">Order not found.</p>
        <Link
          href="/dashboard/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#111111]"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Orders
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/orders"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#666666] hover:text-[#111111]"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Orders
      </Link>

      <PageHeader
        title={`Order ${order.orderId}`}
        subtitle={`Placed on ${order.createdAt} • ${order.product}`}
        showDemoBadge={order.isDemo}
        actions={<StatusBadge status={order.status} />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[#111111]">
            Order Summary
          </h2>
          <dl className="divide-y divide-[#EAEAEA] text-sm">
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">Selected Package</dt>
              <dd className="font-medium">{order.product}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">Domain Name</dt>
              <dd className="font-mono text-xs">{order.domainName}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">Payment Method</dt>
              <dd>{order.paymentMethod}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">Total Amount</dt>
              <dd className="font-semibold">
                {order.amountDzd.toLocaleString("en-US")} DA
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">Related Invoice</dt>
              <dd>
                <Link
                  href={`/dashboard/invoices/${order.invoiceId}`}
                  className="text-xs font-medium text-[#dc2626] hover:underline"
                >
                  View Invoice
                </Link>
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[#111111]">
            Provisioning Progress
          </h2>
          <div className="space-y-3">
            {order.steps.map((step) => (
              <div key={step.label} className="flex items-center gap-3">
                {step.completed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-[#999999] shrink-0" />
                )}
                <span
                  className={`text-sm ${
                    step.completed
                      ? "font-medium text-[#111111]"
                      : "text-[#666666]"
                  }`}
                >
                  {step.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
