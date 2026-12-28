"use client";

import React, { useState } from "react";
import { Plus } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import { AdminBadge, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../_components/ui";
import type { CouponPromotion } from "@/lib/admin-types";

export default function AdminPromotionsPage() {
  const { data, loading, runAction } = useAdmin();
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<"Percentage" | "Fixed DZD">("Percentage");
  const [discountValue, setDiscountValue] = useState(15);
  const [maxUses, setMaxUses] = useState(50);

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Coupons & Promotions" subtitle="Manage promotional discount codes, validity windows, and usage limits." />

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await runAction({ action: "coupon.create", code, discountType, discountValue, maxUses });
          if (ok) setCode("");
        }}
        className="rounded-lg border border-[#EAEAEA] bg-white p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
      >
        <div>
          <label className="block text-[11px] font-medium text-[#666666] mb-1">Coupon Code</label>
          <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="RAMADAN25" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs font-mono uppercase" />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#666666] mb-1">Type</label>
          <select value={discountType} onChange={(e) => setDiscountType(e.target.value as typeof discountType)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs bg-white">
            <option>Percentage</option>
            <option>Fixed DZD</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#666666] mb-1">Value</label>
          <input type="number" required value={discountValue} onChange={(e) => setDiscountValue(Number(e.target.value))} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#666666] mb-1">Max Uses</label>
          <input type="number" required value={maxUses} onChange={(e) => setMaxUses(Number(e.target.value))} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
        </div>
        <button type="submit" className="h-8 px-4 rounded bg-[#111111] text-white text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> Create Coupon
        </button>
      </form>

      <AdminDataTable<CouponPromotion>
        rows={data.coupons}
        rowKey={(c) => c.id}
        columns={[
          { key: "code", header: "Code", render: (c) => <span className="font-mono font-semibold">{c.code}</span> },
          { key: "discount", header: "Discount", render: (c) => <span>{c.discountValue}{c.discountType === "Percentage" ? "%" : " DA"}</span> },
          { key: "usage", header: "Usage", render: (c) => <span>{c.usedCount} / {c.maxUses}</span> },
          { key: "productScope", header: "Scope", render: (c) => <span>{c.productScope}</span> },
          { key: "validUntil", header: "Valid Until", render: (c) => <span>{c.validUntil}</span> },
          { key: "active", header: "Status", render: (c) => <AdminBadge status={c.active ? "Active" : "Inactive"} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (c) => (
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => runAction({ action: "coupon.toggle", couponId: c.id })}
                  className="text-xs text-[#111111] hover:underline cursor-pointer"
                >
                  {c.active ? "Disable" : "Enable"}
                </button>
                <button
                  type="button"
                  onClick={() => runAction({ action: "coupon.delete", couponId: c.id })}
                  className="text-xs text-[#dc2626] hover:underline cursor-pointer"
                >
                  Delete
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
