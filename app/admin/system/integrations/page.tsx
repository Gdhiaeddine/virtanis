"use client";

import React from "react";
import { Plug } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminIntegrationsPage() {
  const { data, loading, showToast } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Integrations" subtitle="Manage connected payment gateways, hosting panels, registrars, DNS, and email delivery." />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.integrations.map((intg) => (
          <div key={intg.id} className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3 text-xs">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Plug className="w-4 h-4 text-[#111111]" />
                <div>
                  <h3 className="text-sm font-semibold text-[#111111]">{intg.name}</h3>
                  <p className="text-[#666666]">{intg.category}</p>
                </div>
              </div>
              <AdminBadge status={intg.status} />
            </div>
            <p className="text-[#666666]">Last Sync: {intg.lastSync.slice(0, 16).replace("T", " ")}</p>
            <button
              type="button"
              onClick={() => showToast(`Tested ${intg.name}: Connection OK`)}
              className="w-full h-8 rounded border border-[#EAEAEA] font-medium hover:bg-[#FAFAFA] cursor-pointer"
            >
              Test Connection
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
