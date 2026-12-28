"use client";

import React, { useState } from "react";
import { Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { usePortal } from "../_components/PortalContext";
import {
  DashboardLoadingState,
  DataTable,
  PageHeader,
  StatusBadge,
} from "../_components/ui";
import { api } from "@/lib/api-client";
import type { SslCertificate } from "@/lib/portal-types";

export default function SslCertificatesPage() {
  const { data, loading, runAction, showToast } = usePortal();
  const [domainInput, setDomainInput] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="SSL Certificates"
        subtitle={
          lastSyncedAt
            ? `Monitor TLS certificates, auto-renewal status, and issue new Let's Encrypt certificates. Last synced: ${lastSyncedAt}`
            : "Monitor TLS certificates, auto-renewal status, and issue new Let's Encrypt certificates."
        }
        showDemoBadge={data.sslCertificates.some((c) => c.isDemo)}
      />

      {syncError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#dc2626]">
          {syncError}
        </div>
      )}

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await runAction({
            action: "ssl.enable",
            domain: domainInput,
          });
          if (ok) setDomainInput("");
        }}
        className="rounded-lg border border-[#EAEAEA] bg-white p-4 flex flex-col sm:flex-row gap-3 items-end"
      >
        <div className="flex-1 w-full">
          <label className="block text-xs font-medium text-[#666666] mb-1">
            Issue Free Let&apos;s Encrypt SSL for Domain
          </label>
          <input
            type="text"
            required
            placeholder="shop.atlas-tech.dz"
            value={domainInput}
            onChange={(e) => setDomainInput(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm font-mono"
          />
        </div>
        <button
          type="submit"
          className="h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Enable SSL
        </button>
      </form>

      <DataTable<SslCertificate>
        rows={data.sslCertificates}
        rowKey={(c) => c.id}
        searchPlaceholder="Search certificates by domain..."
        searchFilter={(c, q) =>
          c.domain.toLowerCase().includes(q) ||
          c.issuer.toLowerCase().includes(q)
        }
        filterOptions={["Active", "Pending", "Expiring Soon", "Expired", "Error"]}
        filterFn={(c, v) => c.status === v}
        columns={[
          {
            key: "domain",
            header: "Domain",
            sortValue: (c) => c.domain,
            render: (c) => (
              <span className="font-mono text-xs font-semibold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                {c.domain}
              </span>
            ),
          },
          {
            key: "type",
            header: "Certificate Type",
            render: (c) => (
              <div>
                <p className="text-xs font-medium text-[#111111]">{c.type}</p>
                <p className="text-[11px] text-[#777777]">{c.issuer}</p>
              </div>
            ),
          },
          {
            key: "issuedAt",
            header: "Issued Date",
            render: (c) => (
              <span className="text-xs text-[#666666]">{c.issuedAt}</span>
            ),
          },
          {
            key: "expiresAt",
            header: "Expiration Date",
            sortValue: (c) => c.expiresAt,
            render: (c) => <span className="text-xs">{c.expiresAt}</span>,
          },
          {
            key: "status",
            header: "Status",
            render: (c) => <StatusBadge status={c.status} />,
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (c) => (
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    setSyncError(null);
                    if (c.hostingId) {
                      try {
                        const res = (await api.portal.action({
                          action: "hosting.sslStatus",
                          hostingId: c.hostingId,
                          domain: c.domain,
                        })) as Record<string, unknown>;
                        setLastSyncedAt(new Date().toLocaleTimeString());
                        showToast(
                          typeof res.message === "string"
                            ? res.message
                            : `${c.domain}: SSL status synced`
                        );
                        return;
                      } catch (err) {
                        const msg =
                          err instanceof Error ? err.message : "SSL check failed";
                        setSyncError(msg);
                        showToast(msg, "error");
                        return;
                      }
                    }
                    setLastSyncedAt(new Date().toLocaleTimeString());
                    showToast(
                      `${c.domain}: ${c.status} (${c.issuer}), expires ${c.expiresAt}`
                    );
                  }}
                  className="text-xs text-[#666666] hover:text-[#111111] cursor-pointer"
                >
                  Check Status
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (c.hostingId) {
                      void runAction({
                        action: "hosting.sslEnable",
                        hostingId: c.hostingId,
                        domain: c.domain,
                      });
                    } else {
                      void runAction({ action: "ssl.renew", sslId: c.id });
                    }
                  }}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-[#EAEAEA] text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Renew
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
