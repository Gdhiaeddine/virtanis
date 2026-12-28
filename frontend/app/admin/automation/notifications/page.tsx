"use client";

import React, { useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminNotificationTemplatesPage() {
  const { data, loading, runAction, runActionWithData } = useAdmin();
  const [dnsDomain, setDnsDomain] = useState("virtanis.net");
  const [dnsChecks, setDnsChecks] = useState<
    { recordType: string; host: string; configured: boolean; recommendedValue: string }[] | null
  >(null);

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const emailLogs = data.emailLogs ?? [];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Notification Templates & Email Delivery"
        subtitle="Manage transactional email templates, verify SPF/DKIM/DMARC DNS records, and retry failed deliveries."
      />

      {/* SPF / DKIM / DMARC Verification */}
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#111111]" />
            <h2 className="text-sm font-semibold">Transactional Email DNS (SPF / DKIM / DMARC)</h2>
          </div>
          <div className="flex items-center gap-2">
            <input
              value={dnsDomain}
              onChange={(e) => setDnsDomain(e.target.value)}
              className="h-8 px-2.5 rounded border border-[#EAEAEA] font-mono text-xs"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await runActionWithData({
                  action: "email.verifyDns",
                  domain: dnsDomain,
                });
                const payload = res.data as { checks?: typeof dnsChecks } | undefined;
                if (payload?.checks) setDnsChecks(payload.checks);
              }}
              className="h-8 px-3 rounded bg-[#111111] text-white text-xs font-medium cursor-pointer"
            >
              Verify DNS
            </button>
          </div>
        </div>
        {dnsChecks && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            {dnsChecks.map((c) => (
              <div key={c.recordType} className="rounded border border-[#EAEAEA] bg-[#FAFAFA] p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{c.recordType}</span>
                  <AdminBadge status={c.configured ? "Active" : "Failed"} />
                </div>
                <p className="font-mono text-[11px] text-[#666666]">{c.host}</p>
                <p className="font-mono text-[10px] text-[#777777] break-all">{c.recommendedValue}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Templates */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.templates.map((t) => (
          <div key={t.id} className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{t.name}</h3>
              <button
                type="button"
                onClick={() =>
                  runAction({
                    action: "automation.sendTestTemplate",
                    templateId: t.id,
                  })
                }
                className="h-7 px-2.5 rounded border border-[#EAEAEA] hover:bg-[#FAFAFA] cursor-pointer"
              >
                Send Test
              </button>
            </div>
            <p><strong>Subject:</strong> <span className="font-mono">{t.subject}</span></p>
            <p className="text-[#666666] bg-[#FAFAFA] border border-[#EAEAEA] rounded p-2.5 font-mono">{t.body}</p>
            <p className="text-[11px] text-[#777777]">Variables: {t.variables.join(", ")}</p>
          </div>
        ))}
      </div>

      {/* Email Delivery & Failed Email Tracking */}
      <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EAEAEA]">
          <h2 className="text-sm font-semibold">Email Delivery History &amp; Failed Email Tracking</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[10px] uppercase text-[#666666]">
                <th className="px-4 py-3">Recipient</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Error / Timestamp</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {emailLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-[#666666]">
                    No email delivery logs recorded yet.
                  </td>
                </tr>
              ) : (
                emailLogs.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 font-mono">{e.toEmail}</td>
                    <td className="px-4 py-3">{e.subject}</td>
                    <td className="px-4 py-3">{e.provider}</td>
                    <td className="px-4 py-3"><AdminBadge status={e.status} /></td>
                    <td className="px-4 py-3 text-[#666666] max-w-xs truncate">
                      {e.errorMessage || (e.sentAt ? e.sentAt.slice(0, 16).replace("T", " ") : e.createdAt.slice(0, 16).replace("T", " "))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {e.status === "Failed" && (
                        <button
                          type="button"
                          onClick={() => runAction({ action: "email.retry", emailLogId: e.id })}
                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded bg-[#111111] text-white text-xs cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" /> Retry
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
