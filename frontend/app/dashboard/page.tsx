"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Globe,
  HardDrive,
  MessageCircle,
  Network,
  Plus,
  Receipt,
  Server,
  ShoppingBag,
} from "lucide-react";
import { usePortal } from "./_components/PortalContext";
import {
  DashboardLoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
} from "./_components/ui";

export default function DashboardOverviewPage() {
  const { data, loading, error } = usePortal();

  if (loading) return <DashboardLoadingState />;
  if (error || !data) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-[#dc2626]">
        {error ?? "Unable to load dashboard."}
      </div>
    );
  }

  const activeServices = [
    ...data.hosting.map((h) => ({
      id: h.id,
      name: h.planName,
      type: "Web Hosting",
      host: h.primaryDomain,
      status: h.status,
      renewsAt: h.renewsAt,
      href: `/dashboard/hosting/${h.id}`,
    })),
    ...data.vps.map((v) => ({
      id: v.id,
      name: `${v.name} (${v.planName})`,
      type: "VPS Server",
      host: v.hostname,
      status: v.status,
      renewsAt: v.renewsAt,
      href: `/dashboard/vps/${v.id}`,
    })),
  ];

  const activeDomainsCount = data.domains.filter(
    (d) => d.status === "Active"
  ).length;
  const pendingInvoicesTotal = data.invoices
    .filter((i) => i.status === "Unpaid" || i.status === "Overdue")
    .reduce((sum, i) => sum + i.totalDzd, 0);
  const openTicketsCount = data.tickets.filter(
    (t) => t.status === "Open" || t.status === "Waiting for Customer"
  ).length;

  const totalDiskUsed = data.hosting.reduce((s, h) => s + h.diskUsedGb, 0);
  const totalDiskLimit = data.hosting.reduce((s, h) => s + h.diskLimitGb, 0);
  const diskPct =
    totalDiskLimit > 0
      ? Math.min(100, Math.round((totalDiskUsed / totalDiskLimit) * 100))
      : 0;
  const hasSoftQuota = data.hosting.some((h) => h.softQuota);

  const emailUsedMb = data.mailboxes.reduce((s, m) => s + m.usedMb, 0);
  const emailLimitMb = data.mailboxes.reduce((s, m) => s + m.quotaMb, 0);

  const relevantNotifications: {
    id: string;
    title: string;
    detail: string;
    href: string;
    tone: "warning" | "info";
  }[] = [
    ...data.invoices
      .filter((i) => i.status === "Unpaid" || i.status === "Overdue")
      .map((i) => ({
        id: `inv-${i.id}`,
        title: `${i.status} Invoice ${i.invoiceNumber}`,
        detail: `${i.totalDzd.toLocaleString("en-US")} DA due ${i.dueDate}`,
        href: `/dashboard/invoices/${i.id}`,
        tone: "warning" as const,
      })),
    ...data.domains
      .filter((d) => d.status === "Expiring Soon" || d.status === "Expired")
      .map((d) => ({
        id: `dom-${d.id}`,
        title: `Domain ${d.status}: ${d.name}`,
        detail: `Expires ${d.expiresAt}`,
        href: `/dashboard/domains/${d.id}`,
        tone: "warning" as const,
      })),
    ...data.tickets
      .filter(
        (t) => t.status === "Waiting for Customer" || t.status === "Open"
      )
      .map((t) => ({
        id: `tkt-${t.id}`,
        title: `Ticket #${t.ticketNumber}: ${t.status}`,
        detail: t.subject,
        href: `/dashboard/support/${t.id}`,
        tone: "info" as const,
      })),
    ...data.orders
      .filter(
        (o) =>
          o.status === "Payment Review" ||
          o.status === "Pending Payment" ||
          o.status === "Failed"
      )
      .map((o) => ({
        id: `ord-${o.orderId}`,
        title: `Order ${o.orderId}: ${o.status}`,
        detail: o.product,
        href: `/dashboard/orders/${o.orderId}`,
        tone: "info" as const,
      })),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Welcome back. Here's an overview of your services."
        showDemoBadge={data.user.id === "usr_demo_virtanis"}
        actions={
          <Link
            href="/checkout"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-sm font-medium hover:bg-zinc-800 transition-colors"
          >
            <Plus className="w-4 h-4 text-[#ef4444]" />
            Order New Service
          </Link>
        }
      />

      {/* Section A — Account Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Services"
          value={activeServices.filter((s) => s.status === "Active").length}
          secondary={`${activeServices.length} provisioned`}
          icon={Server}
        />
        <StatCard
          label="Active Domains"
          value={activeDomainsCount}
          secondary={`${data.domains.length} total registered`}
          icon={Globe}
        />
        <StatCard
          label="Pending Invoices"
          value={`${pendingInvoicesTotal.toLocaleString("en-US")} DA`}
          secondary={
            pendingInvoicesTotal > 0 ? "Action required" : "All settled"
          }
          icon={Receipt}
        />
        <StatCard
          label="Open Support Tickets"
          value={openTicketsCount}
          secondary={`${data.tickets.length} total tickets`}
          icon={MessageCircle}
        />
      </div>

      {/* Section B — My Active Services */}
      <section className="rounded-lg border border-[#EAEAEA] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EAEAEA] flex items-center justify-between">
          <div>
            <h2
              className="text-sm font-semibold text-[#111111]"
              style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
            >
              My Active Services
            </h2>
            <p className="text-xs text-[#666666]">
              Shared hosting containers and KVM VPS instances
            </p>
          </div>
          <Link
            href="/dashboard/hosting"
            className="text-xs font-medium text-[#111111] hover:text-[#dc2626] inline-flex items-center gap-1"
          >
            View all <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EAEAEA] bg-[#FAFAFA] text-[11px] font-semibold uppercase tracking-wider text-[#666666]">
                <th className="px-5 py-3">Service Name</th>
                <th className="px-5 py-3">Service Type</th>
                <th className="px-5 py-3">Domain / Hostname</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Next Due Date</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA] text-sm">
              {activeServices.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-[#666666]"
                  >
                    No active services yet.{" "}
                    <Link
                      href="/checkout"
                      className="text-[#dc2626] font-medium hover:underline"
                    >
                      Order your first hosting plan
                    </Link>
                    .
                  </td>
                </tr>
              ) : (
                activeServices.map((svc) => (
                  <tr key={svc.id} className="hover:bg-[#FAFAFA]">
                    <td className="px-5 py-3.5 font-medium text-[#111111]">
                      {svc.name}
                    </td>
                    <td className="px-5 py-3.5 text-[#666666]">{svc.type}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#111111]">
                      {svc.host}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={svc.status} />
                    </td>
                    <td className="px-5 py-3.5 text-[#666666]">
                      {svc.renewsAt}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        href={svc.href}
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium text-[#111111] hover:bg-[#F3F3F3]"
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section C + Section E */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Section C — Usage Overview */}
        <section className="lg:col-span-1 rounded-lg border border-[#EAEAEA] bg-white p-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2
                className="text-sm font-semibold text-[#111111]"
                style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
              >
                Usage Overview
              </h2>
              <HardDrive className="w-4 h-4 text-[#777777]" />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#666666]">Hosting Disk Space</span>
                <span className="font-medium text-[#111111]">
                  {totalDiskUsed.toFixed(1)} GB / {totalDiskLimit} GB ({diskPct}%)
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#F1F1F1] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#111111] transition-all"
                  style={{ width: `${diskPct}%` }}
                />
              </div>
              {hasSoftQuota && (
                <p className="text-[11px] text-[#777777]">
                  Includes estimated soft quota limits on entry shared plans.
                </p>
              )}
            </div>

            {data.mailboxes.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-[#EAEAEA]">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#666666]">Email Storage</span>
                  <span className="font-medium text-[#111111]">
                    {(emailUsedMb / 1024).toFixed(2)} GB /{" "}
                    {(emailLimitMb / 1024).toFixed(1)} GB
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#F1F1F1] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#dc2626]"
                    style={{
                      width: `${
                        emailLimitMb > 0
                          ? Math.min(100, Math.round((emailUsedMb / emailLimitMb) * 100))
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-[#777777]">
                  Mailbox storage is counted within your hosting disk quota.
                </p>
              </div>
            )}
          </div>

          <Link
            href="/dashboard/backups"
            className="text-xs font-medium text-[#111111] hover:text-[#dc2626] inline-flex items-center gap-1 pt-2 border-t border-[#EAEAEA]"
          >
            Inspect backups &amp; snapshots <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </section>

        {/* Section D — Recent Invoices */}
        <section className="lg:col-span-2 rounded-lg border border-[#EAEAEA] bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EAEAEA] flex items-center justify-between">
            <h2
              className="text-sm font-semibold text-[#111111]"
              style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
            >
              Recent Invoices
            </h2>
            <Link
              href="/dashboard/invoices"
              className="text-xs font-medium text-[#111111] hover:text-[#dc2626] inline-flex items-center gap-1"
            >
              All invoices <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAEAEA] bg-[#FAFAFA] text-[11px] font-semibold uppercase tracking-wider text-[#666666]">
                  <th className="px-5 py-3">Invoice</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Description</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA] text-sm">
                {data.invoices.slice(0, 4).map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#FAFAFA]">
                    <td className="px-5 py-3 font-mono text-xs font-medium">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-5 py-3 text-xs text-[#666666]">
                      {inv.issueDate}
                    </td>
                    <td className="px-5 py-3 text-xs text-[#111111] max-w-[240px] truncate">
                      {inv.description}
                    </td>
                    <td className="px-5 py-3 font-medium whitespace-nowrap">
                      {inv.totalDzd.toLocaleString("en-US")} DA
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={inv.status} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={`/dashboard/invoices/${inv.id}`}
                        className="text-xs font-medium text-[#111111] hover:text-[#dc2626]"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Section E (Recent Orders + Notifications) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 rounded-lg border border-[#EAEAEA] bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EAEAEA] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#777777]" />
              <h2
                className="text-sm font-semibold text-[#111111]"
                style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
              >
                Recent Orders
              </h2>
            </div>
            <Link
              href="/dashboard/orders"
              className="text-xs font-medium text-[#111111] hover:text-[#dc2626] inline-flex items-center gap-1"
            >
              All orders <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAEAEA] bg-[#FAFAFA] text-[11px] font-semibold uppercase tracking-wider text-[#666666]">
                  <th className="px-5 py-3">Order</th>
                  <th className="px-5 py-3">Product</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA] text-sm">
                {data.orders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-8 text-center text-xs text-[#666666]"
                    >
                      No orders placed yet.{" "}
                      <Link
                        href="/checkout"
                        className="text-[#dc2626] font-medium hover:underline"
                      >
                        Place your first order
                      </Link>
                      .
                    </td>
                  </tr>
                ) : (
                  data.orders.slice(0, 5).map((ord) => (
                    <tr key={ord.orderId} className="hover:bg-[#FAFAFA]">
                      <td className="px-5 py-3 font-mono text-xs font-medium">
                        {ord.orderId}
                      </td>
                      <td className="px-5 py-3 text-xs text-[#111111] max-w-[240px] truncate">
                        {ord.product}
                      </td>
                      <td className="px-5 py-3 text-xs text-[#666666]">
                        {ord.createdAt}
                      </td>
                      <td className="px-5 py-3 font-medium whitespace-nowrap">
                        {ord.amountDzd.toLocaleString("en-US")} DA
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge status={ord.status} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          href={`/dashboard/orders/${ord.orderId}`}
                          className="text-xs font-medium text-[#111111] hover:text-[#dc2626]"
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-lg border border-[#EAEAEA] bg-white p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2
                className="text-sm font-semibold text-[#111111]"
                style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
              >
                Notifications
              </h2>
              <Bell className="w-4 h-4 text-[#777777]" />
            </div>

            {relevantNotifications.length === 0 ? (
              <p className="text-xs text-[#666666] py-4 text-center">
                You&apos;re all caught up. No action required.
              </p>
            ) : (
              <div className="space-y-2">
                {relevantNotifications.slice(0, 4).map((notif) => (
                  <Link
                    key={notif.id}
                    href={notif.href}
                    className="flex items-start gap-2.5 rounded-md border border-[#EAEAEA] bg-[#FAFAFA] hover:bg-white hover:border-[#111111] px-3 py-2.5 transition-colors"
                  >
                    <AlertTriangle
                      className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                        notif.tone === "warning"
                          ? "text-[#dc2626]"
                          : "text-[#666666]"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#111111] truncate">
                        {notif.title}
                      </p>
                      <p className="text-[11px] text-[#666666] truncate">
                        {notif.detail}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <Link
            href="/dashboard/settings/notifications"
            className="text-xs font-medium text-[#111111] hover:text-[#dc2626] inline-flex items-center gap-1 pt-2 border-t border-[#EAEAEA]"
          >
            Notification preferences <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </section>
      </div>

      {/* Section F (Recent Activity) + Section G (Quick Actions) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 rounded-lg border border-[#EAEAEA] bg-white p-5">
          <h2
            className="text-sm font-semibold text-[#111111] mb-4"
            style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
          >
            Recent Activity
          </h2>
          <div className="space-y-4">
            {data.activities.slice(0, 5).map((act, idx) => (
              <div key={act.id} className="flex gap-3 relative">
                <div className="flex flex-col items-center">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#111111] mt-1 shrink-0" />
                  {idx < Math.min(4, data.activities.length - 1) && (
                    <span className="w-px flex-1 bg-[#EAEAEA] mt-1" />
                  )}
                </div>
                <div className="pb-2 min-w-0">
                  <p className="text-sm font-medium text-[#111111]">
                    {act.title}
                  </p>
                  <p className="text-xs text-[#666666] truncate">{act.detail}</p>
                  <p className="text-[11px] text-[#888888] mt-0.5">
                    {act.createdAt.slice(0, 10)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-[#EAEAEA] bg-white p-5">
          <h2
            className="text-sm font-semibold text-[#111111] mb-4"
            style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
          >
            Quick Actions
          </h2>
          <div className="grid grid-cols-1 gap-2.5">
            {[
              {
                label: "Register a Domain",
                href: "/#domains",
                icon: Globe,
              },
              {
                label: "Order Hosting",
                href: "/checkout?service=web-hosting",
                icon: Server,
              },
              {
                label: "Create VPS",
                href: "/checkout?service=vps",
                icon: Activity,
              },
              {
                label: "Manage DNS",
                href: "/dashboard/dns",
                icon: Network,
              },
              {
                label: "Create Support Ticket",
                href: "/dashboard/support",
                icon: MessageCircle,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] hover:bg-white hover:border-[#111111] transition-colors text-sm font-medium text-[#111111]"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 text-[#666666]" />
                    {item.label}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#888888]" />
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
