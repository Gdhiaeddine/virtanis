"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useAdmin } from "../_components/AdminContext";
import {
  AdminBadge,
  AdminConfirmDialog,
  AdminDataTable,
  AdminLoadingState,
  AdminPageHeader,
} from "../_components/ui";
import type { AdminVps } from "@/lib/admin-types";

export default function AdminVpsPage() {
  const { data, loading, runAction } = useAdmin();
  const [confirmReboot, setConfirmReboot] = useState<AdminVps | null>(null);
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="VPS Management"
        subtitle="Manage customer KVM VPS instances, provider nodes, and power state."
      />
      <AdminDataTable<AdminVps>
        rows={data.vps}
        rowKey={(v) => v.id}
        searchPlaceholder="Search VPS by ID, hostname, IP, or customer..."
        searchFilter={(v, q) =>
          v.id.toLowerCase().includes(q) ||
          v.hostname.toLowerCase().includes(q) ||
          v.ipAddress.includes(q) ||
          v.customerName.toLowerCase().includes(q)
        }
        filterOptions={["Active", "Suspended", "Pending"]}
        filterFn={(v, val) => v.status === val}
        exportFileName="virtanis-vps"
        columns={[
          { key: "id", header: "VPS ID", render: (v) => <Link href={`/admin/vps/${v.id}`} className="font-mono font-semibold hover:text-[#dc2626]">{v.id}</Link> },
          { key: "customerName", header: "Customer", render: (v) => <span>{v.customerName}</span> },
          { key: "hostname", header: "Hostname / IP", render: (v) => <div><p className="font-mono font-medium">{v.hostname}</p><p className="font-mono text-[11px] text-[#666666]">{v.ipAddress}</p></div> },
          { key: "provider", header: "Provider / Loc", render: (v) => <span>{v.provider} ({v.location})</span> },
          { key: "specs", header: "Specs", render: (v) => <span>{v.cpu} vCPU / {v.ramGb}G / {v.storageGb}G</span> },
          { key: "powerState", header: "Power", render: (v) => <AdminBadge status={v.powerState} /> },
          { key: "status", header: "Status", render: (v) => <AdminBadge status={v.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (v) => (
              <div className="inline-flex gap-2">
                <Link href={`/admin/vps/${v.id}`} className="text-xs font-medium hover:underline">Manage</Link>
                <button type="button" onClick={() => setConfirmReboot(v)} className="text-xs text-[#dc2626] hover:underline cursor-pointer">
                  Reboot
                </button>
              </div>
            ),
          },
        ]}
      />

      <AdminConfirmDialog
        open={Boolean(confirmReboot)}
        title={`Reboot ${confirmReboot?.hostname ?? "VPS"}?`}
        description={`Rebooting ${confirmReboot?.customerName ?? "the customer"}'s VPS (${confirmReboot?.id ?? ""}) will briefly interrupt all hosted services.`}
        confirmLabel="Reboot VPS"
        destructive
        onCancel={() => setConfirmReboot(null)}
        onConfirm={async () => {
          const target = confirmReboot;
          setConfirmReboot(null);
          if (!target) return;
          await runAction({ action: "vps.power", vpsId: target.id, command: "Restart" });
        }}
      />
    </div>
  );
}
