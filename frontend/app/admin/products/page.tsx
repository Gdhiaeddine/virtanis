"use client";

import React, { useState } from "react";
import { Plus } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import { AdminBadge, AdminConfirmDialog, AdminLoadingState, AdminPageHeader } from "../_components/ui";
import type { AdminProduct } from "@/lib/admin-types";

export default function AdminProductsPage() {
  const { data, loading, runAction } = useAdmin();
  const [showCreate, setShowCreate] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState<AdminProduct | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<"Shared Hosting" | "Domains" | "VPS" | "Email Services" | "Add-ons">("Shared Hosting");
  const [sellingPriceDzd, setSellingPriceDzd] = useState(5000);
  const [supplierCostDzd, setSupplierCostDzd] = useState(1800);
  const [billingPeriod, setBillingPeriod] = useState<"year" | "month">("year");
  const [providerName, setProviderName] = useState("Plus Datacenter DZ");
  const [specsSummary, setSpecsSummary] = useState("10 GB NVMe • 15 emails • PHP + Node.js");

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const estMargin = sellingPriceDzd - supplierCostDzd;
  const estPct = sellingPriceDzd > 0 ? Math.round((estMargin / sellingPriceDzd) * 100) : 0;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Pricing & Packages"
        subtitle="Configure Virtanis products, DZD selling prices, supplier costs, and profit margins."
        actions={
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#111111] text-white text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#ef4444]" /> Create Product
          </button>
        }
      />

      {showCreate && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await runAction({
              action: "product.create",
              name,
              category,
              sellingPriceDzd,
              supplierCostDzd,
              billingPeriod,
              providerName,
              specsSummary,
            });
            if (ok) {
              setName("");
              setShowCreate(false);
            }
          }}
          className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#666666] mb-1">Package Name</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="V-Enterprise" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#666666] mb-1">Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as typeof category)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs bg-white">
                <option>Shared Hosting</option>
                <option>Domains</option>
                <option>VPS</option>
                <option>Email Services</option>
                <option>Add-ons</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#666666] mb-1">Provider</label>
              <input required value={providerName} onChange={(e) => setProviderName(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#666666] mb-1">Selling Price (DZD)</label>
              <input type="number" required value={sellingPriceDzd} onChange={(e) => setSellingPriceDzd(Number(e.target.value))} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#666666] mb-1">Supplier Cost (DZD)</label>
              <input type="number" required value={supplierCostDzd} onChange={(e) => setSupplierCostDzd(Number(e.target.value))} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#666666] mb-1">Billing Cycle</label>
              <select value={billingPeriod} onChange={(e) => setBillingPeriod(e.target.value as "year" | "month")} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs bg-white">
                <option value="year">Annual (/year)</option>
                <option value="month">Monthly (/month)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Resource Configuration</label>
            <input required value={specsSummary} onChange={(e) => setSpecsSummary(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#EAEAEA] text-xs">
            <span>
              Margin Calculator: <strong className="text-emerald-700">{estMargin.toLocaleString("en-US")} DA ({estPct}%)</strong>
            </span>
            <button type="submit" className="h-8 px-4 rounded bg-[#111111] text-white font-medium cursor-pointer">Save Package</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {data.products.map((p) => {
          const margin = p.sellingPriceDzd - p.supplierCostDzd;
          return (
            <div key={p.id} className="rounded-lg border border-[#EAEAEA] bg-white p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#666666]">{p.category}</span>
                  <AdminBadge status={p.enabled ? "Active" : "Inactive"} />
                </div>
                <h3 className="text-base font-semibold text-[#111111]">{p.name}</h3>
                <p className="text-xs text-[#666666]">{p.specsSummary}</p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs py-3 border-y border-[#EAEAEA]">
                <div>
                  <span className="text-[#777777] block">Selling</span>
                  <span className="font-semibold">{p.sellingPriceDzd.toLocaleString("en-US")} DA/{p.billingPeriod}</span>
                </div>
                <div>
                  <span className="text-[#777777] block">Cost</span>
                  <span>{p.supplierCostDzd.toLocaleString("en-US")} DA</span>
                </div>
                <div>
                  <span className="text-[#777777] block">Margin</span>
                  <span className="font-semibold text-emerald-700">{margin.toLocaleString("en-US")} DA</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-[#666666]">{p.activeSubscribers} active subscribers</span>
                <button
                  type="button"
                  onClick={() => {
                    if (p.enabled) setConfirmDisable(p);
                    else void runAction({ action: "product.toggle", productId: p.id });
                  }}
                  className="h-7 px-2.5 rounded border border-[#EAEAEA] font-medium hover:bg-[#FAFAFA] cursor-pointer"
                >
                  {p.enabled ? "Disable" : "Enable"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <AdminConfirmDialog
        open={Boolean(confirmDisable)}
        title={`Disable ${confirmDisable?.name ?? "Product"}?`}
        description={`Disabling this product removes it from new orders. It currently has ${confirmDisable?.activeSubscribers ?? 0} active subscribers whose existing services are unaffected.`}
        confirmLabel="Disable Product"
        destructive
        onCancel={() => setConfirmDisable(null)}
        onConfirm={async () => {
          const target = confirmDisable;
          setConfirmDisable(null);
          if (!target) return;
          await runAction({ action: "product.toggle", productId: target.id });
        }}
      />
    </div>
  );
}
