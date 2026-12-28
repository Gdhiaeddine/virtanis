"use client";

import React from "react";
import Link from "next/link";
import { Activity, Cpu, Plus, RotateCw, Terminal } from "lucide-react";
import { usePortal } from "../_components/PortalContext";
import {
  DashboardLoadingState,
  PageHeader,
  StatusBadge,
} from "../_components/ui";
import { api } from "@/lib/api-client";

export default function VpsServersPage() {
  const { data, loading, runAction, showToast } = usePortal();

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  const vpsIntegrated = Boolean(data.vpsProviderIntegrated);
  const caps = data.vpsCapabilities ?? {
    power: false,
    console: false,
    sshKeys: false,
    osReinstall: false,
    monitoring: false,
    backups: false,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="VPS Servers"
        subtitle="Manage your KVM virtual private servers, compute resources, and snapshots."
        showDemoBadge={data.vps.some((v) => v.isDemo)}
        actions={
          <Link
            href="/checkout?service=vps"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-sm font-medium hover:bg-zinc-800"
          >
            <Plus className="w-4 h-4 text-[#ef4444]" />
            Deploy New VPS
          </Link>
        }
      />

      {data.vps.length === 0 ? (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-10 text-center text-sm text-[#666666]">
          No VPS instances provisioned yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {data.vps.map((v) => (
            <div
              key={v.id}
              className="rounded-lg border border-[#EAEAEA] bg-white p-5 flex flex-col justify-between gap-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-[#111111]" />
                    <Link
                      href={`/dashboard/vps/${v.id}`}
                      className="text-base font-semibold text-[#111111] hover:text-[#dc2626]"
                      style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
                    >
                      {v.name} — {v.planName}
                    </Link>
                  </div>
                  <p className="font-mono text-xs text-[#666666]">
                    {v.hostname} • {v.publicIp}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={v.powerState} />
                  <StatusBadge status={v.status} />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-y border-[#EAEAEA] py-3.5">
                <div>
                  <span className="text-[#777777] block">OS</span>
                  <span className="font-medium text-[#111111]">{v.os}</span>
                </div>
                <div>
                  <span className="text-[#777777] block">CPU / RAM</span>
                  <span className="font-medium text-[#111111]">
                    {v.vcpu} vCPU / {v.ramGb} GB
                  </span>
                </div>
                <div>
                  <span className="text-[#777777] block">NVMe Storage</span>
                  <span className="font-medium text-[#111111]">
                    {v.diskUsedGb} / {v.diskGb} GB
                  </span>
                </div>
                <div>
                  <span className="text-[#777777] block">Renewal Date</span>
                  <span className="font-medium text-[#111111]">
                    {v.renewsAt}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  {vpsIntegrated && caps.power && (
                    <button
                      type="button"
                      onClick={() =>
                        runAction({
                          action: "vps.power",
                          vpsId: v.id,
                          command: "restart",
                        })
                      }
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium text-[#111111] hover:bg-[#FAFAFA] cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" /> Reboot
                    </button>
                  )}
                  {vpsIntegrated && caps.console && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = (await api.portal.action({
                            action: "vps.console",
                            vpsId: v.id,
                          })) as Record<string, unknown>;
                          const payload = res.data as { consoleUrl?: string } | undefined;
                          if (payload?.consoleUrl) {
                            window.open(payload.consoleUrl, "_blank", "noopener,noreferrer");
                          } else {
                            showToast("Console URL unavailable from provider.", "error");
                          }
                        } catch (err) {
                          showToast(
                            err instanceof Error ? err.message : "Console unavailable",
                            "error"
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium text-[#111111] hover:bg-[#FAFAFA] cursor-pointer"
                    >
                      <Terminal className="w-3.5 h-3.5" /> Console
                    </button>
                  )}
                  {(!vpsIntegrated || (!caps.power && !caps.console)) && (
                    <span className="text-[11px] text-[#777777]">
                      Operational controls unavailable
                    </span>
                  )}
                </div>

                <Link
                  href={`/dashboard/vps/${v.id}`}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800"
                >
                  <Activity className="w-3.5 h-3.5" /> Manage VPS
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
