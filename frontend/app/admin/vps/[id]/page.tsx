"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Play, Power, RefreshCw, RotateCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAdmin } from "../../_components/AdminContext";
import {
  AdminBadge,
  AdminConfirmDialog,
  AdminLoadingState,
  AdminPageHeader,
} from "../../_components/ui";

export default function AdminVpsDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { data, loading, runAction } = useAdmin();
  const [confirmOff, setConfirmOff] = useState(false);
  const [confirmReboot, setConfirmReboot] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (loading) return <AdminLoadingState />;
  const v = data?.vps.find((x) => x.id === params.id);
  if (!data || !v) {
    return <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center text-sm text-[#666666]">VPS not found.</div>;
  }

  return (
    <div className="space-y-5">
      <Link href="/admin/vps" className="inline-flex items-center gap-1.5 text-xs text-[#666666] hover:text-[#111111]">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to VPS Servers
      </Link>

      <AdminPageHeader
        title={`${v.id} — ${v.hostname}`}
        subtitle={`${v.customerName} • ${v.provider} (${v.location}) • ${v.ipAddress}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AdminBadge status={v.powerState} />
            <button type="button" onClick={() => runAction({ action: "vps.sync", vpsId: v.id })} className="inline-flex items-center gap-1 h-8 px-3 rounded border border-[#EAEAEA] bg-white text-xs cursor-pointer">
              <RefreshCw className="w-3 h-3" /> Sync
            </button>
            <button type="button" onClick={() => runAction({ action: "vps.power", vpsId: v.id, command: "Online" })} className="inline-flex items-center gap-1 h-8 px-3 rounded bg-[#111111] text-white text-xs cursor-pointer">
              <Play className="w-3 h-3" /> Start
            </button>
            <button type="button" onClick={() => setConfirmReboot(true)} className="inline-flex items-center gap-1 h-8 px-3 rounded border border-[#EAEAEA] bg-white text-xs cursor-pointer">
              <RotateCw className="w-3 h-3" /> Reboot
            </button>
            <button type="button" onClick={() => setConfirmOff(true)} className="inline-flex items-center gap-1 h-8 px-3 rounded border border-red-200 bg-red-50 text-[#dc2626] text-xs cursor-pointer">
              <Power className="w-3 h-3" /> Power Off
            </button>
            <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex items-center gap-1 h-8 px-3 rounded bg-[#dc2626] text-white text-xs cursor-pointer">
              <Trash2 className="w-3 h-3" /> Delete
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5">
          <h2 className="text-sm font-semibold mb-3">Provider &amp; Compute</h2>
          <dl className="divide-y divide-[#EAEAEA]">
            <div className="py-2 flex justify-between"><dt className="text-[#666666]">Provider Resource ID</dt><dd className="font-mono">{v.providerResourceId}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-[#666666]">OS</dt><dd>{v.os}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-[#666666]">Compute</dt><dd>{v.cpu} vCPU / {v.ramGb} GB RAM / {v.storageGb} GB NVMe</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-[#666666]">IPv4</dt><dd className="font-mono">{v.ipAddress}</dd></div>
          </dl>
        </div>
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5">
          <h2 className="text-sm font-semibold mb-3">Billing &amp; Margin</h2>
          <dl className="divide-y divide-[#EAEAEA]">
            <div className="py-2 flex justify-between"><dt className="text-[#666666]">Selling Price</dt><dd>{v.sellingPriceDzd.toLocaleString("en-US")} DA / mo</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-[#666666]">Supplier Cost</dt><dd>{v.supplierCostDzd.toLocaleString("en-US")} DA / mo</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-[#666666]">Profit Estimate</dt><dd className="font-semibold text-emerald-700">{(v.sellingPriceDzd - v.supplierCostDzd).toLocaleString("en-US")} DA / mo</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-[#666666]">Renewal Date</dt><dd>{v.renewalDate}</dd></div>
          </dl>
        </div>
      </div>

      <AdminConfirmDialog
        open={confirmOff}
        title={`Power Off ${v.hostname}?`}
        description="Powering off this customer VPS will immediately interrupt hosted services."
        confirmLabel="Power Off"
        destructive
        onCancel={() => setConfirmOff(false)}
        onConfirm={async () => {
          setConfirmOff(false);
          await runAction({ action: "vps.power", vpsId: v.id, command: "Offline" });
        }}
      />

      <AdminConfirmDialog
        open={confirmReboot}
        title={`Reboot ${v.hostname}?`}
        description="Rebooting this customer VPS will briefly interrupt all hosted services."
        confirmLabel="Reboot VPS"
        destructive
        onCancel={() => setConfirmReboot(false)}
        onConfirm={async () => {
          setConfirmReboot(false);
          await runAction({ action: "vps.power", vpsId: v.id, command: "Restart" });
        }}
      />

      <AdminConfirmDialog
        open={confirmDelete}
        title={`Destroy ${v.hostname}?`}
        description="Deleting this VPS permanently destroys the instance and its storage volume on the provider."
        confirmLabel="Destroy VPS"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false);
          const ok = await runAction({ action: "vps.delete", vpsId: v.id });
          if (ok) router.push("/admin/vps");
        }}
      />
    </div>
  );
}
