"use client";

import React, { useState } from "react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminConfirmDialog, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../../_components/ui";
import type { ProviderServer } from "@/lib/admin-types";

export default function AdminProviderServersPage() {
  const { data, loading, runAction } = useAdmin();
  const [confirmMaintenance, setConfirmMaintenance] = useState<ProviderServer | null>(null);
  const [editingServer, setEditingServer] = useState<ProviderServer | null>(null);
  const [editMaxAccounts, setEditMaxAccounts] = useState("");
  const [editMaxStorageGb, setEditMaxStorageGb] = useState("");
  const [editAcceptingOrders, setEditAcceptingOrders] = useState(true);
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
          {
            key: "activeServices",
            header: "Capacity",
            render: (s) => (
              <span className="font-mono">
                {s.activeServices} / {s.maxAccounts ?? "∞"}
              </span>
            ),
          },
          {
            key: "allocatedStorageGb",
            header: "Storage",
            render: (s) => (
              <span className="font-mono">
                {s.allocatedStorageGb ?? 0} / {s.maxStorageGb != null ? `${s.maxStorageGb} GB` : "∞"}
              </span>
            ),
          },
          { key: "acceptingOrders", header: "New Orders", render: (s) => <span>{s.acceptingOrders ? "Enabled" : "Paused"}</span> },
          { key: "status", header: "Status", render: (s) => <AdminBadge status={s.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (s) => (
              <div className="inline-flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setEditingServer(s);
                    setEditMaxAccounts(s.maxAccounts != null ? String(s.maxAccounts) : "");
                    setEditMaxStorageGb(s.maxStorageGb != null ? String(s.maxStorageGb) : "");
                    setEditAcceptingOrders(s.acceptingOrders);
                  }}
                  className="text-xs font-medium text-[#111111] hover:text-[#dc2626] cursor-pointer"
                >
                  Capacity
                </button>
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
              </div>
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

      {editingServer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await runAction({
                action: "server.configure",
                serverId: editingServer.id,
                maxAccounts: editMaxAccounts.trim() === "" ? null : Number(editMaxAccounts),
                maxStorageGb: editMaxStorageGb.trim() === "" ? null : Number(editMaxStorageGb),
                acceptingOrders: editAcceptingOrders,
              });
              if (ok) setEditingServer(null);
            }}
            className="w-full max-w-sm rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-4"
          >
            <div>
              <h3 className="text-sm font-semibold text-[#111111]">
                Configure Capacity — {editingServer.name}
              </h3>
              <p className="text-xs text-[#666666] mt-0.5">
                Current active services: {editingServer.activeServices}
              </p>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="text-[#666666]">Max Accounts (leave blank for unlimited)</span>
              <input
                type="number"
                min={1}
                value={editMaxAccounts}
                onChange={(e) => setEditMaxAccounts(e.target.value)}
                placeholder="Unlimited"
                className="w-full h-9 px-3 rounded border border-[#EAEAEA]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#666666]">Max Storage GB (leave blank for unlimited)</span>
              <input
                type="number"
                min={1}
                value={editMaxStorageGb}
                onChange={(e) => setEditMaxStorageGb(e.target.value)}
                placeholder="Unlimited"
                className="w-full h-9 px-3 rounded border border-[#EAEAEA]"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-[#111111]">
              <input
                type="checkbox"
                checked={editAcceptingOrders}
                onChange={(e) => setEditAcceptingOrders(e.target.checked)}
              />
              <span>Accepting new orders</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingServer(null)}
                className="h-8 px-3 rounded border border-[#EAEAEA] text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-8 px-4 rounded bg-[#111111] text-white text-xs font-medium cursor-pointer"
              >
                Save Capacity
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
