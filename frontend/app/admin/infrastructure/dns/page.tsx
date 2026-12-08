"use client";

import React from "react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../../_components/ui";
import type { AdminDnsZone } from "@/lib/admin-types";

export default function AdminDnsManagementPage() {
  const { data, loading, showToast } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="DNS Management"
        subtitle="Manage PowerDNS and Cloudflare authoritative zones while preserving MX, SPF, DKIM, and DMARC records."
      />
      <AdminDataTable<AdminDnsZone>
        rows={data.dnsZones}
        rowKey={(z) => z.id}
        searchPlaceholder="Search DNS zones..."
        searchFilter={(z, q) => z.domain.toLowerCase().includes(q) || z.provider.toLowerCase().includes(q)}
        columns={[
          { key: "domain", header: "Domain Zone", render: (z) => <span className="font-mono font-semibold">{z.domain}</span> },
          { key: "provider", header: "DNS Provider", render: (z) => <span>{z.provider}</span> },
          { key: "recordsCount", header: "Records", render: (z) => <span>{z.recordsCount}</span> },
          { key: "dnssecStatus", header: "DNSSEC", render: (z) => <AdminBadge status={z.dnssecStatus === "Enabled" ? "Active" : "Inactive"} /> },
          { key: "zoneStatus", header: "Status", render: (z) => <AdminBadge status={z.zoneStatus} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (z) => (
              <button type="button" onClick={() => showToast(`Resynchronized zone ${z.domain} via ${z.provider}`)} className="text-xs font-medium text-[#111111] hover:text-[#dc2626] cursor-pointer">
                Resync Zone
              </button>
            ),
          },
        ]}
      />
    </div>
  );
}
