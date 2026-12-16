"use client";

import React from "react";
import { useAdmin } from "../_components/AdminContext";
import { usePermissions } from "../_components/usePermissions";
import { AdminBadge, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../_components/ui";
import type { AdminSslCert } from "@/lib/admin-types";

export default function AdminSslPage() {
  const { data, loading, runAction } = useAdmin();
  const { can } = usePermissions();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const canRenew = can("ssl.renew");

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="SSL Certificates"
        subtitle="Monitor TLS certificate issuance, expiration, and ACME renewals across all customer domains."
      />
      <AdminDataTable<AdminSslCert>
        rows={data.sslCerts}
        rowKey={(c) => c.id}
        searchPlaceholder="Search certificates..."
        searchFilter={(c, q) => c.domain.toLowerCase().includes(q) || c.customerName.toLowerCase().includes(q)}
        filterOptions={["Active", "Expiring", "Expired", "Failed"]}
        filterFn={(c, v) => c.status === v}
        columns={[
          { key: "domain", header: "Domain", render: (c) => <span className="font-mono font-semibold">{c.domain}</span> },
          { key: "customerName", header: "Customer", render: (c) => <span>{c.customerName}</span> },
          { key: "certType", header: "Type", render: (c) => <span>{c.certType}</span> },
          { key: "issueDate", header: "Issued", render: (c) => <span className="text-[#666666]">{c.issueDate}</span> },
          { key: "expirationDate", header: "Expires", render: (c) => <span>{c.expirationDate}</span> },
          { key: "status", header: "Status", render: (c) => <AdminBadge status={c.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (c) => (
              <React.Fragment>
                {canRenew && (
                  <button type="button" onClick={() => runAction({ action: "ssl.renew", sslId: c.id })} className="text-xs font-medium text-[#111111] hover:text-[#dc2626] cursor-pointer">
                    Renew / Reissue
                  </button>
                )}
              </React.Fragment>
            ),
          },
        ]}
      />
    </div>
  );
}
