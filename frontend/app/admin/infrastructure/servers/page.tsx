"use client";

import React, { useState } from "react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminConfirmDialog, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../../_components/ui";
import type { ProviderServer } from "@/lib/admin-types";

export default function AdminProviderServersPage() {
  const { data, loading, runAction } = useAdmin();
  const [confirmMaintenance, setConfirmMaintenance] = useState<ProviderServer | null>(null);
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
                onClick={() => {
                  if (s.status === "Maintenance") {
                    void runAction({ action: "server.toggleMaintenance", serverId: s.id });
                  } else {
                    setConfirmMaintenance(s);
                  }
                }}
                className="text-xs font-medium text-[#111111] hover:text-[#dc2626] cursor-pointer"
              >
                {s.status === "Maintenance" ? "Exit Maintenance" : "Maintenance Mode"}
              </button>
            ),
          },
        ]}
      />

      <AdminConfirmDialog
        open={Boolean(confirmMaintenance)}
        title={`Put ${confirmMaintenance?.name ?? "Server"} into Maintenance Mode?`}
        description={`${confirmMaintenance?.name ?? "This server"} currently hosts ${confirmMaintenance?.activeServices ?? 0} active services. Maintenance mode pauses new orders and may affect customer workloads.`}
        confirmLabel="Enter Maintenance"
        destructive
        onCancel={() => setConfirmMaintenance(null)}
        onConfirm={async () => {
          const target = confirmMaintenance;
          setConfirmMaintenance(null);
          if (!target) return;
          await runAction({ action: "server.toggleMaintenance", serverId: target.id });
        }}
      />
    </div>
  );
}
