"use client";

import React, { useState } from "react";
import { Plus } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function CustomerGroupsPage() {
  const { data, loading, runAction } = useAdmin();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [discountPercent, setDiscountPercent] = useState(0);

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Customer Groups"
        subtitle="Classify customers and configure optional pricing discounts without altering RBAC permissions."
      />

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await runAction({ action: "group.create", name, description, discountPercent });
          if (ok) {
            setName("");
            setDescription("");
            setDiscountPercent(0);
          }
        }}
        className="rounded-lg border border-[#EAEAEA] bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-[11px] font-medium text-[#666666] mb-1">Group Name</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Enterprise Partners" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#666666] mb-1">Description</label>
          <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Volume hosting clients" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#666666] mb-1">Discount (%)</label>
          <input type="number" min={0} max={50} value={discountPercent} onChange={(e) => setDiscountPercent(Number(e.target.value))} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
        </div>
        <button type="submit" className="h-8 px-4 rounded bg-[#111111] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> Create Group
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.groups.map((g) => (
          <div key={g.id} className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111111]">{g.name}</h3>
              <span className="px-2 py-0.5 rounded bg-[#FAFAFA] border border-[#EAEAEA] text-xs font-medium">
                {g.discountPercent}% off
              </span>
            </div>
            <p className="text-xs text-[#666666]">{g.description}</p>
            <p className="text-xs font-medium text-[#111111] pt-2 border-t border-[#EAEAEA]">
              {g.customerCount} customers assigned
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
