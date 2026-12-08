"use client";

import React from "react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../../_components/ui";
import type { ProviderServer } from "@/lib/admin-types";

export default function AdminProviderServersPage() {
  const { data, loading, runAction } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Provider Servers" subtitle="Manage physical and virtual nodes, order acceptance, and maintenance mode." />
      <AdminDataTable<ProviderServer>
        rows={data.servers}
        rowKey={(s) => s.id}
        searchPlaceholder="Search servers..."
        searchFilter={(s, q) => s.name.toLowerCase().includes(q) || s.providerName.toLowerCase().includes(q) || s.ipAddress.includes(q)}
        filterOptions={["Online", "Warning", "Offline", "Maintenance"]}
        filterFn={(s, v) => s.status === v}
        columns={[
          { key: "name", header: "Server Name", render: (s) => <span className="font-mono font-semibold">{s.name}</span> },
          { key: "providerName", header: "Provider", render: (s) => <span>{s.providerName}</span> },
          { key: "location", header: "Location", render: (s) => <span>{s.location}</span> },
          { key: "ipAddress", header: "IP Address", render: (s) => <span className="font-mono">{s.ipAddress}</span> },
          { key: "activeServices", header: "Services", render: (s) => <span>{s.activeServices}</span> },
          { key: "acceptingOrders", header: "New Orders", render: (s) => <span>{s.acceptingOrders ? "Enabled" : "Paused"}</span> },
          { key: "status", header: "Status", render: (s) => <AdminBadge status={s.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (s) => (
              <button
                type="button"
                onClick={() => runAction({ action: "server.toggleMaintenance", serverId: s.id })}
                className="text-xs font-medium text-[#111111] hover:text-[#dc2626] cursor-pointer"
              >
                {s.status === "Maintenance" ? "Exit Maintenance" : "Maintenance Mode"}
              </button>
            ),
          },
        ]}
      />
    </div>
  );
}
