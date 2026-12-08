"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, RefreshCw, Shield } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminProviderDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, runAction } = useAdmin();

  if (loading) return <AdminLoadingState />;
  const prv = data?.providers.find((p) => p.id === params.id);
  if (!data || !prv) {
    return <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center text-sm text-[#666666]">Provider not found.</div>;
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <Link href="/admin/providers" className="inline-flex items-center gap-1.5 text-xs text-[#666666] hover:text-[#111111]">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Providers
      </Link>

      <AdminPageHeader
        title={prv.name}
        subtitle={`${prv.type} • ${prv.location}`}
        actions={
          <div className="flex items-center gap-2">
            <AdminBadge status={prv.connectionStatus} />
            <button type="button" onClick={() => runAction({ action: "provider.test", providerId: prv.id })} className="inline-flex items-center gap-1.5 h-8 px-3 rounded bg-[#111111] text-white text-xs cursor-pointer">
              <RefreshCw className="w-3.5 h-3.5" /> Test Connection
            </button>
          </div>
        }
      />

      <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-4">
        <h2 className="text-sm font-semibold flex items-center gap-1.5">
          <Shield className="w-4 h-4" /> API Configuration (Encrypted &amp; Masked)
        </h2>
        <dl className="divide-y divide-[#EAEAEA]">
          <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Endpoint</dt><dd className="font-mono">{prv.endpoint}</dd></div>
          <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Auth Method</dt><dd>{prv.authMethod}</dd></div>
          <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">API Secret</dt><dd className="font-mono text-[#666666]">{prv.maskedSecret}</dd></div>
          <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Last Successful Sync</dt><dd>{prv.lastSync}</dd></div>
        </dl>
      </div>
    </div>
  );
}
