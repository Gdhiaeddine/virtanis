"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Plus, Server, X } from "lucide-react";
import { usePortal } from "../_components/PortalContext";
import {
  DashboardLoadingState,
  DataTable,
  PageHeader,
  StatusBadge,
} from "../_components/ui";
import { api } from "@/lib/api-client";
import type { HostingServiceRecord } from "@/lib/portal-types";

export default function WebHostingPage() {
  const { data, loading, runAction, showToast } = usePortal();
  const [upgradeTarget, setUpgradeTarget] =
    useState<HostingServiceRecord | null>(null);
  const [targetPlanId, setTargetPlanId] = useState("Pro Business");
  const [upgradeNotes, setUpgradeNotes] = useState("");
  const [cancelTarget, setCancelTarget] =
    useState<HostingServiceRecord | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  const openSso = async (hostingId: string) => {
    try {
      const res = (await api.portal.action({
        action: "hosting.sso",
        hostingId,
        target: "panel",
      })) as Record<string, unknown>;
      const payload = res.data as { redirectUrl?: string } | undefined;
      if (payload?.redirectUrl) {
        window.open(payload.redirectUrl, "_blank", "noopener,noreferrer");
      } else {
        showToast("Unable to launch cPanel SSO session.", "error");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "cPanel SSO is unavailable.",
        "error"
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Web Hosting"
        subtitle="Manage your websites and hosting subscriptions."
        showDemoBadge={data.hosting.some((h) => h.isDemo)}
        actions={
          <Link
            href="/checkout?service=web-hosting"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-sm font-medium hover:bg-zinc-800"
          >
            <Plus className="w-4 h-4 text-[#ef4444]" />
            Order Hosting
          </Link>
        }
      />

      <DataTable<HostingServiceRecord>
        rows={data.hosting}
        rowKey={(h) => h.id}
        searchPlaceholder="Search hosting plans or domains..."
        searchFilter={(h, q) =>
          h.planName.toLowerCase().includes(q) ||
          h.primaryDomain.toLowerCase().includes(q) ||
          h.serverName.toLowerCase().includes(q) ||
          h.serverLocation.toLowerCase().includes(q)
        }
        filterOptions={[
          "Active",
          "Pending",
          "Suspended",
          "Expired",
          "Provisioning",
        ]}
        filterFn={(h, v) => h.status === v}
        emptyMessage="No web hosting subscriptions found."
        columns={[
          {
            key: "planName",
            header: "Hosting Plan",
            sortValue: (h) => h.planName,
            render: (h) => (
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#777777]" />
                <Link
                  href={`/dashboard/hosting/${h.id}`}
                  className="font-medium text-[#111111] hover:text-[#dc2626]"
                >
                  {h.planName}
                </Link>
              </div>
            ),
          },
          {
            key: "primaryDomain",
            header: "Primary Domain",
            sortValue: (h) => h.primaryDomain,
            render: (h) => (
              <span className="font-mono text-xs text-[#111111]">
                {h.primaryDomain}
              </span>
            ),
          },
          {
            key: "serverLocation",
            header: "Location",
            render: (h) => (
              <span className="text-xs text-[#666666]">
                {h.serverLocation || h.serverName || "—"}
              </span>
            ),
          },
          {
            key: "storage",
            header: "Disk / Bandwidth / Email",
            render: (h) => {
              const pct =
                h.diskLimitGb > 0
                  ? Math.min(100, Math.round((h.diskUsedGb / h.diskLimitGb) * 100))
                  : 0;
              return (
                <div className="w-44 space-y-1">
                  <div className="text-xs text-[#111111]">
                    Disk: {h.diskUsedGb} / {h.diskLimitGb} GB
                    {h.softQuota ? " (soft)" : ""}
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#EFEFEF]">
                    <div
                      className="h-full rounded-full bg-[#111111]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[#666666]">
                    BW: {h.trafficUsedGb} / {h.trafficLimitGb} GB • Mail:{" "}
                    {h.mailboxesUsed}/{h.mailboxesLimit}
                  </div>
                </div>
              );
            },
          },
          {
            key: "status",
            header: "Status",
            render: (h) => <StatusBadge status={h.status} />,
          },
          {
            key: "renewsAt",
            header: "Next Renewal",
            sortValue: (h) => h.renewsAt,
            render: (h) => <span className="text-[#666666]">{h.renewsAt}</span>,
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (h) => (
              <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                <Link
                  href={`/dashboard/hosting/${h.id}`}
                  className="inline-flex items-center h-8 px-2.5 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium text-[#111111] hover:bg-[#F3F3F3]"
                >
                  Manage
                </Link>
                <button
                  type="button"
                  onClick={() => void openSso(h.id)}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
                >
                  cPanel <ArrowUpRight className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUpgradeTarget(h);
                    setTargetPlanId("Pro Business");
                    setUpgradeNotes("");
                  }}
                  className="inline-flex items-center h-8 px-2.5 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium text-[#111111] hover:bg-[#F3F3F3] cursor-pointer"
                >
                  Upgrade
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCancelTarget(h);
                    setCancelReason("");
                  }}
                  className="inline-flex items-center h-8 px-2.5 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium text-[#dc2626] hover:bg-red-50 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ),
          },
        ]}
      />

      {upgradeTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setUpgradeTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-[#EAEAEA] bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#111111]">
                Request Plan Upgrade
              </h2>
              <button
                type="button"
                onClick={() => setUpgradeTarget(null)}
                className="text-[#666666] hover:text-[#111111] cursor-pointer"
                aria-label="Close upgrade modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#666666]">
              Current plan: <strong>{upgradeTarget.planName}</strong> (
              {upgradeTarget.primaryDomain})
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await runAction({
                  action: "hosting.requestUpgrade",
                  hostingId: upgradeTarget.id,
                  targetPlanId,
                  notes: upgradeNotes,
                });
                if (ok) setUpgradeTarget(null);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-[#666666] mb-1">
                  Target Package
                </label>
                <select
                  value={targetPlanId}
                  onChange={(e) => setTargetPlanId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm bg-white"
                >
                  <option value="Starter Plus">Starter Plus</option>
                  <option value="Pro Business">Pro Business</option>
                  <option value="Enterprise Cloud">Enterprise Cloud</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#666666] mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  rows={3}
                  value={upgradeNotes}
                  onChange={(e) => setUpgradeNotes(e.target.value)}
                  placeholder="Any preferred billing cycle or migration notes..."
                  className="w-full p-3 rounded-lg border border-[#EAEAEA] text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUpgradeTarget(null)}
                  className="h-9 px-4 rounded-lg border border-[#EAEAEA] text-xs font-medium text-[#111111] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
                >
                  Submit Upgrade Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setCancelTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-[#EAEAEA] bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#111111]">
                Request Service Cancellation
              </h2>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="text-[#666666] hover:text-[#111111] cursor-pointer"
                aria-label="Close cancellation modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#666666]">
              Service: <strong>{cancelTarget.planName}</strong> (
              {cancelTarget.primaryDomain})
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await runAction({
                  action: "hosting.requestCancellation",
                  hostingId: cancelTarget.id,
                  reason: cancelReason,
                });
                if (ok) setCancelTarget(null);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-[#666666] mb-1">
                  Reason for Cancellation
                </label>
                <textarea
                  rows={3}
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Tell us why you want to cancel..."
                  className="w-full p-3 rounded-lg border border-[#EAEAEA] text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="h-9 px-4 rounded-lg border border-[#EAEAEA] text-xs font-medium text-[#111111] cursor-pointer"
                >
                  Keep Service
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-lg bg-[#dc2626] text-white text-xs font-medium hover:bg-red-700 cursor-pointer"
                >
                  Submit Cancellation Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
