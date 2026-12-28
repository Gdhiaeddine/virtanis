"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Download,
  Globe,
  MessageCircle,
  Server,
  ShoppingCart,
  Users,
} from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import {
  AdminBadge,
  AdminLoadingState,
  AdminPageHeader,
  AdminStatCard,
} from "../_components/ui";

export default function AdminDashboardPage() {
  const { data, loading, error } = useAdmin();
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "12m">("30d");

  if (loading) return <AdminLoadingState />;
  if (error || !data) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-[#dc2626]">
        {error ?? "Unable to load admin dashboard."}
      </div>
    );
  }

  const rawSeries = data.revenueSeries?.[range] ?? [];
  const series = rawSeries.map((pt) => ({
    label: pt.label,
    current: pt.amountDzd,
  }));
  const totalRevenue = series.reduce((s, x) => s + x.current, 0);
  const maxBar = Math.max(...series.map((s) => s.current), 1);

  const activeCustomers = data.customers.filter((c) => c.status === "Active").length;
  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const newThisMonth = data.customers.filter((c) =>
    c.registeredAt.startsWith(currentMonthPrefix)
  ).length;
  const activeHosting =
    data.services.filter((s) => s.type === "Web Hosting" && s.status === "Active")
      .length +
    data.hostingServices.filter((s) => s.status === "Active").length;
  const activeVps = data.vps.filter((v) => v.status === "Active").length;
  const activeDomains = data.domains.filter((d) => d.status === "Active").length;
  const expiringDomains = data.domains.filter((d) => d.status === "Expiring Soon").length;
  const pendingOrders = data.orders.filter(
    (o) => o.paymentStatus !== "Paid" || o.provisioningStatus !== "Completed"
  ).length;
  const openTickets = data.tickets.filter(
    (t) => t.status === "Open" || t.status === "Pending"
  ).length;
  const outstandingInvoicesTotal = data.invoices
    .filter((i) => i.status === "Unpaid" || i.status === "Overdue")
    .reduce((sum, i) => sum + i.amountDzd, 0);
  const expiringServicesCount = data.services.filter((s) => {
    if (!s.nextDueDate) return false;
    const diffDays = (new Date(s.nextDueDate).getTime() - Date.now()) / 86400000;
    return diffDays >= 0 && diffDays <= 30;
  }).length;

  const hostingCount =
    data.services.filter((s) => s.type === "Web Hosting").length +
    data.hostingServices.length;
  const totalDistCount =
    hostingCount + data.vps.length + data.domains.length + data.emails.length;
  const pctOf = (n: number) =>
    totalDistCount > 0 ? Math.round((n / totalDistCount) * 100) : 0;
  const dist = [
    { label: "Web Hosting", count: hostingCount, pct: pctOf(hostingCount) },
    { label: "VPS", count: data.vps.length, pct: pctOf(data.vps.length) },
    { label: "Domains", count: data.domains.length, pct: pctOf(data.domains.length) },
    { label: "Email Services", count: data.emails.length, pct: pctOf(data.emails.length) },
  ];

  const pendingTasks = [
    { label: "Orders awaiting payment verification", count: data.verifications.filter((v) => v.status === "Pending").length, href: "/admin/payments/verification" },
    { label: "Hosting provisioning failures", count: data.provisioningJobs.filter((j) => j.status === "Failed").length, href: "/admin/infrastructure/provisioning" },
    { label: "Domains expiring soon", count: expiringDomains, href: "/admin/domains" },
    { label: "Overdue invoices", count: data.invoices.filter((i) => i.status === "Overdue").length, href: "/admin/invoices" },
    { label: "Support tickets awaiting response", count: openTickets, href: "/admin/support" },
    { label: "Services requiring renewal (30d)", count: expiringServicesCount, href: "/admin/automation/renewals" },
  ];

  const exportExecutiveCsv = () => {
    const rows = [
      ["Metric", "Value"],
      ["Total Customers", String(data.customers.length)],
      ["Active Customers", String(activeCustomers)],
      ["Active Services", String(activeHosting + activeVps)],
      ["Active Domains", String(activeDomains)],
      ["Pending Orders", String(pendingOrders)],
      ["Period Revenue (DZD)", String(totalRevenue)],
      ["Outstanding Invoices (DZD)", String(outstandingInvoicesTotal)],
      ["Expiring Services (30d)", String(expiringServicesCount)],
      ["Provisioning Failures", String(data.provisioningJobs.filter((j) => j.status === "Failed").length)],
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `virtanis-executive-report-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Dashboard"
        subtitle="Overview of your hosting business and infrastructure."
        actions={
          <div className="flex items-center gap-2">
            <select
              value={range}
              onChange={(e) => setRange(e.target.value as typeof range)}
              className="h-8 px-2.5 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium"
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="12m">Last 12 months</option>
            </select>
            <button
              type="button"
              onClick={exportExecutiveCsv}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export Report
            </button>
          </div>
        }
      />

      {/* SECTION A — 6 Business Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <AdminStatCard label="Total Customers" value={data.customers.length} secondary={`${activeCustomers} active • +${newThisMonth} this month`} icon={Users} />
        <AdminStatCard label="Active Services" value={activeHosting + activeVps} secondary={`${activeHosting} Web • ${activeVps} VPS`} icon={Server} />
        <AdminStatCard label="Active Domains" value={activeDomains} secondary={`${expiringDomains} expiring soon`} icon={Globe} />
        <AdminStatCard label="Period Revenue" value={`${totalRevenue.toLocaleString("en-US")} DA`} secondary={`${outstandingInvoicesTotal.toLocaleString("en-US")} DA unpaid`} icon={BarChart3} />
        <AdminStatCard label="Pending Orders" value={pendingOrders} secondary="Action needed" icon={ShoppingCart} />
        <AdminStatCard label="Open Tickets" value={openTickets} secondary={`${data.tickets.length} total tickets`} icon={MessageCircle} />
      </div>

      {/* SECTION B (Revenue 65%) + SECTION C (Service Distribution 35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-8 rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#111111]">Revenue Overview (DZD)</h2>
              <p className="text-xs text-[#666666]">
                Total: <strong>{totalRevenue.toLocaleString("en-US")} DA</strong> ({range} window)
              </p>
            </div>
            <div className="inline-flex rounded-md border border-[#EAEAEA] p-0.5 bg-[#FAFAFA] text-xs">
              {(["7d", "30d", "90d", "12m"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-2.5 py-1 rounded cursor-pointer ${range === r ? "bg-[#111111] text-white font-medium" : "text-[#666666] hover:text-[#111111]"}`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="h-44 flex items-end gap-3 pt-4 border-t border-[#EAEAEA]">
            {series.map((bar) => (
              <div key={bar.label} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                <div className="w-full flex items-end gap-1 h-32 justify-center">
                  <div
                    className="w-full max-w-[28px] bg-[#111111] rounded-t"
                    style={{ height: `${Math.max(8, Math.round((bar.current / maxBar) * 100))}%` }}
                    title={`${bar.label}: ${bar.current.toLocaleString("en-US")} DA`}
                  />
                </div>
                <span className="text-[11px] text-[#666666]">{bar.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-4 rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#111111]">Services Distribution</h2>
          <div className="space-y-3.5 pt-1">
            {dist.map((d) => (
              <div key={d.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[#111111] font-medium">{d.label}</span>
                  <span className="text-[#666666]">
                    {d.count} ({d.pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#EFEFEF] overflow-hidden">
                  <div className="h-full rounded-full bg-[#111111]" style={{ width: `${d.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* SECTION D — Infrastructure Status */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#111111]">Infrastructure Status</h2>
          <Link href="/admin/infrastructure/monitoring" className="text-xs font-medium text-[#111111] hover:text-[#dc2626] inline-flex items-center gap-1">
            View Infrastructure <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {data.servers.map((srv) => (
            <div key={srv.id} className="rounded-lg border border-[#EAEAEA] bg-white p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#111111] truncate">{srv.name}</p>
                  <p className="text-[11px] text-[#666666] truncate">
                    {srv.providerName} • {srv.location}
                  </p>
                </div>
                <AdminBadge status={srv.status} />
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] pt-2 border-t border-[#EAEAEA]">
                <div>
                  <span className="text-[#777777] block">CPU</span>
                  <span className="font-medium">{srv.cpuPercent !== null ? `${srv.cpuPercent}%` : "N/A"}</span>
                </div>
                <div>
                  <span className="text-[#777777] block">RAM</span>
                  <span className="font-medium">{srv.ramPercent !== null ? `${srv.ramPercent}%` : "N/A"}</span>
                </div>
                <div>
                  <span className="text-[#777777] block">Services</span>
                  <span className="font-medium">{srv.activeServices}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION E (Recent Orders) + SECTION F (Recent Customers) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <section className="rounded-lg border border-[#EAEAEA] bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-[#EAEAEA] flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent Orders</h2>
            <Link href="/admin/orders" className="text-xs text-[#666666] hover:text-[#111111]">All Orders</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[10px] uppercase text-[#666666]">
                  <th className="px-3.5 py-2.5">Order ID</th>
                  <th className="px-3.5 py-2.5">Customer</th>
                  <th className="px-3.5 py-2.5">Amount</th>
                  <th className="px-3.5 py-2.5">Payment</th>
                  <th className="px-3.5 py-2.5">Provision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {data.orders.slice(0, 5).map((o) => (
                  <tr key={o.orderId} className="hover:bg-[#FAFAFA]">
                    <td className="px-3.5 py-2.5 font-mono font-medium">
                      <Link href={`/admin/orders/${o.orderId}`} className="hover:text-[#dc2626]">{o.orderId}</Link>
                    </td>
                    <td className="px-3.5 py-2.5">{o.customerName}</td>
                    <td className="px-3.5 py-2.5 font-medium">{o.amountDzd.toLocaleString("en-US")} DA</td>
                    <td className="px-3.5 py-2.5"><AdminBadge status={o.paymentStatus} /></td>
                    <td className="px-3.5 py-2.5"><AdminBadge status={o.provisioningStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-lg border border-[#EAEAEA] bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-[#EAEAEA] flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent Customers</h2>
            <Link href="/admin/customers" className="text-xs text-[#666666] hover:text-[#111111]">All Customers</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[10px] uppercase text-[#666666]">
                  <th className="px-3.5 py-2.5">Customer</th>
                  <th className="px-3.5 py-2.5">Email</th>
                  <th className="px-3.5 py-2.5">Services</th>
                  <th className="px-3.5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {data.customers.slice(0, 5).map((c) => (
                  <tr key={c.id} className="hover:bg-[#FAFAFA]">
                    <td className="px-3.5 py-2.5 font-medium">
                      <Link href={`/admin/customers/${c.id}`} className="hover:text-[#dc2626]">{c.name}</Link>
                    </td>
                    <td className="px-3.5 py-2.5 text-[#666666]">{c.email}</td>
                    <td className="px-3.5 py-2.5">{c.activeServices}</td>
                    <td className="px-3.5 py-2.5"><AdminBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* SECTION G (Pending Tasks) + SECTION H (Recent Activity) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#111111]">Pending Operational Tasks</h2>
          <div className="divide-y divide-[#EAEAEA]">
            {pendingTasks.map((t) => (
              <Link key={t.label} href={t.href} className="py-2.5 flex items-center justify-between text-xs hover:text-[#dc2626]">
                <span>{t.label}</span>
                <span className={`px-2 py-0.5 rounded font-semibold ${t.count > 0 ? "bg-red-50 text-[#dc2626]" : "bg-zinc-100 text-zinc-600"}`}>
                  {t.count}
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#111111]">Recent Audit &amp; Platform Activity</h2>
          <div className="divide-y divide-[#EAEAEA]">
            {data.auditLogs.slice(0, 6).map((log) => (
              <div key={log.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                <div>
                  <p className="font-medium text-[#111111]">{log.action}</p>
                  <p className="text-[11px] text-[#666666]">
                    {log.staffName} • {log.resource}
                  </p>
                </div>
                <AdminBadge status={log.result} />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
