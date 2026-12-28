"use client";

import React from "react";
import { Download, Printer } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import { AdminLoadingState, AdminPageHeader, AdminStatCard } from "../_components/ui";
import { BarChart3, Building2, Server, Users } from "lucide-react";

export default function AdminReportsPage() {
  const { data, loading } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const grossServiceRevenue = data.services.reduce((s, x) => s + x.sellingPriceDzd, 0);
  const paidOrderRevenue = data.orders
    .filter((o) => o.paymentStatus === "Paid")
    .reduce((s, o) => s + o.amountDzd, 0);
  const grossRevenue = Math.max(grossServiceRevenue, paidOrderRevenue);
  const supplierCosts = data.services.reduce((s, x) => s + x.supplierCostDzd, 0);
  const refundedTotal = data.refunds
    .filter((r) => r.status === "Approved")
    .reduce((s, r) => s + r.amountDzd, 0);
  const estProfit = grossRevenue - supplierCosts - refundedTotal;

  const exportCsv = () => {
    const rows = [
      ["Category", "Amount (DZD)"],
      ["Gross Revenue", String(grossRevenue)],
      ["Paid Orders Revenue", String(paidOrderRevenue)],
      ["Supplier Costs", String(supplierCosts)],
      ["Approved Refunds", String(refundedTotal)],
      ["Estimated Net Profit", String(estProfit)],
      ["Active Customers", String(data.customers.filter((c) => c.status === "Active").length)],
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `virtanis-financial-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Reports & Analytics"
        subtitle="Financial performance, supplier costs, profit estimates, and infrastructure utilization."
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 h-8 px-3 rounded border border-[#EAEAEA] bg-white text-xs cursor-pointer">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 h-8 px-3 rounded bg-[#111111] text-white text-xs cursor-pointer">
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <AdminStatCard label="Gross Service Revenue" value={`${grossRevenue.toLocaleString("en-US")} DA`} icon={BarChart3} />
        <AdminStatCard label="Supplier Costs" value={`${supplierCosts.toLocaleString("en-US")} DA`} icon={Building2} />
        <AdminStatCard label="Estimated Net Profit" value={`${estProfit.toLocaleString("en-US")} DA`} secondary={`${grossRevenue > 0 ? Math.round((estProfit / grossRevenue) * 100) : 0}% margin`} icon={Server} />
        <AdminStatCard label="Active Customers" value={data.customers.filter((c) => c.status === "Active").length} icon={Users} />
      </div>

      <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-2">
        <h2 className="text-sm font-semibold">Profitability Breakdown Note</h2>
        <p className="text-[#666666]">
          Revenue is tracked separately from estimated profit. Profit estimates deduct recorded supplier costs (Plus Datacenter DZ, Hetzner Cloud, NIC.DZ/ICANN registrar fees) from customer DZD billing.
        </p>
      </div>
    </div>
  );
}
