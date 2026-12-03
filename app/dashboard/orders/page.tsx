"use client";

import React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { usePortal } from "../_components/PortalContext";
import {
  DashboardLoadingState,
  DataTable,
  PageHeader,
  StatusBadge,
} from "../_components/ui";
import type { PortalOrderRecord } from "@/lib/portal-types";

export default function OrdersPage() {
  const { data, loading } = usePortal();

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders"
        subtitle="Track service purchases, payment review, and automated provisioning progress."
        showDemoBadge={data.orders.some((o) => o.isDemo)}
        actions={
          <Link
            href="/checkout"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-sm font-medium hover:bg-zinc-800"
          >
            <Plus className="w-4 h-4 text-[#ef4444]" />
            New Order
          </Link>
        }
      />

      <DataTable<PortalOrderRecord>
        rows={data.orders}
        rowKey={(o) => o.orderId}
        searchPlaceholder="Search orders by ID, product, or domain..."
        searchFilter={(o, q) =>
          o.orderId.toLowerCase().includes(q) ||
          o.product.toLowerCase().includes(q) ||
          o.domainName.toLowerCase().includes(q)
        }
        filterOptions={[
          "Pending Payment",
          "Payment Review",
          "Paid",
          "Provisioning",
          "Active",
          "Failed",
          "Cancelled",
        ]}
        filterFn={(o, v) => o.status === v}
        columns={[
          {
            key: "orderId",
            header: "Order Number",
            sortValue: (o) => o.orderId,
            render: (o) => (
              <Link
                href={`/dashboard/orders/${o.orderId}`}
                className="font-mono text-xs font-semibold text-[#111111] hover:text-[#dc2626]"
              >
                {o.orderId}
              </Link>
            ),
          },
          {
            key: "createdAt",
            header: "Order Date",
            sortValue: (o) => o.createdAt,
            render: (o) => (
              <span className="text-xs text-[#666666]">{o.createdAt}</span>
            ),
          },
          {
            key: "product",
            header: "Product",
            render: (o) => (
              <div>
                <p className="text-sm font-medium text-[#111111]">
                  {o.product}
                </p>
                <p className="text-xs font-mono text-[#666666]">
                  {o.domainName}
                </p>
              </div>
            ),
          },
          {
            key: "amountDzd",
            header: "Amount",
            sortValue: (o) => o.amountDzd,
            render: (o) => (
              <span className="font-medium whitespace-nowrap">
                {o.amountDzd.toLocaleString("en-US")} DA
              </span>
            ),
          },
          {
            key: "paymentStatus",
            header: "Payment Status",
            render: (o) => <StatusBadge status={o.paymentStatus} />,
          },
          {
            key: "status",
            header: "Provisioning",
            render: (o) => <StatusBadge status={o.status} />,
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (o) => (
              <Link
                href={`/dashboard/orders/${o.orderId}`}
                className="inline-flex items-center h-8 px-3 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium text-[#111111] hover:bg-[#FAFAFA]"
              >
                View Order
              </Link>
            ),
          },
        ]}
      />
    </div>
  );
}
