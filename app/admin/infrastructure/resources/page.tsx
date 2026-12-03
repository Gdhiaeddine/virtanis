"use client";

import React from "react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminResourceUsagePage() {
  const { data, loading } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const totalMailGb = data.emails.reduce((s, e) => s + e.storageUsedGb, 0);

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Resource Usage"
        subtitle="Aggregated storage, mailbox, and compute capacity across providers (distinguishing hard vs soft quotas)."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold">Storage &amp; Capacity by Server</h2>
          <div className="space-y-3 text-xs">
            {data.servers.map((s) => (
              <div key={s.id} className="space-y-1">
                <div className="flex justify-between">
                  <span className="font-mono font-medium">{s.name}</span>
                  <span>{s.storagePercent !== null ? `${s.storagePercent}% used` : "Not available"}</span>
                </div>
                <div className="h-2 rounded-full bg-[#EFEFEF] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      (s.storagePercent ?? 0) > 70 ? "bg-[#dc2626]" : "bg-[#111111]"
                    }`}
                    style={{ width: `${s.storagePercent ?? 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">Quota Enforcement Summary</h2>
          <p><strong>Total Email Storage Used:</strong> {totalMailGb.toFixed(2)} GB</p>
          <p><strong>Hard Container Limits:</strong> Enforced on V-Start, V-Business, V-Pro, and KVM VPS nodes.</p>
          <p><strong>Soft Quotas:</strong> Used on entry V-Student containers with warning notifications before throttling.</p>
        </div>
      </div>
    </div>
  );
}
