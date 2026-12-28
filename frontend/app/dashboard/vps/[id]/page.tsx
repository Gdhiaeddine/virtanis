"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  KeyRound,
  Play,
  Power,
  RefreshCw,
  RotateCw,
} from "lucide-react";
import { usePortal } from "../../_components/PortalContext";
import {
  ConfirmDialog,
  DashboardLoadingState,
  PageHeader,
  StatusBadge,
} from "../../_components/ui";

type VpsTab =
  | "overview"
  | "power"
  | "network"
  | "access"
  | "monitoring"
  | "backups"
  | "billing";

export default function VpsDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, runAction } = usePortal();
  const [tab, setTab] = useState<VpsTab>("overview");
  const [rdnsInput, setRdnsInput] = useState("");
  const [reinstallOs, setReinstallOs] = useState("Ubuntu 24.04 LTS");
  const [confirmCmd, setConfirmCmd] = useState<
    "stop" | "restart" | "reinstall" | null
  >(null);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [confirmResetRoot, setConfirmResetRoot] = useState(false);

  if (loading) return <DashboardLoadingState />;
  const server = data?.vps.find((v) => v.id === params.id);
  if (!data || !server) {
    return (
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center space-y-3">
        <p className="text-sm text-[#666666]">VPS server not found.</p>
        <Link
          href="/dashboard/vps"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#111111]"
        >
          <ArrowLeft className="w-4 h-4" /> Back to VPS Servers
        </Link>
      </div>
    );
  }

  const snapshots = data.backups.filter((b) => b.serviceId === server.id);
  const vpsIntegrated = Boolean(data.vpsProviderIntegrated);
  const caps = data.vpsCapabilities ?? {
    power: false,
    console: false,
    sshKeys: false,
    osReinstall: false,
    monitoring: false,
    backups: false,
  };

  const tabs: { key: VpsTab; label: string }[] = [
    { key: "overview", label: "Overview" },
    { key: "power", label: "Power Management" },
    { key: "network", label: "Network" },
    { key: "access", label: "Access" },
    { key: "monitoring", label: "Monitoring" },
    { key: "backups", label: "Backups" },
    { key: "billing", label: "Billing" },
  ];

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/vps"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#666666] hover:text-[#111111]"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to VPS Servers
      </Link>

      <PageHeader
        title={`${server.name} — ${server.planName}`}
        subtitle={`${server.hostname} • ${server.publicIp} • ${server.location}`}
        showDemoBadge={server.isDemo}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={server.powerState} />
            <StatusBadge status={server.status} />
          </div>
        }
      />

      <div className="flex items-center gap-1 border-b border-[#EAEAEA] overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTab(t.key);
              if (t.key === "network") setRdnsInput(server.reverseDns);
            }}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap cursor-pointer ${
              tab === t.key
                ? "border-[#111111] text-[#111111]"
                : "border-transparent text-[#666666] hover:text-[#111111]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-4">
          {vpsIntegrated && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void runAction({ action: "vps.sync", vpsId: server.id })}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Sync Live Resources
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-lg border border-[#EAEAEA] bg-white p-5">
            <h2 className="text-sm font-semibold text-[#111111] mb-3">
              Instance Specifications
            </h2>
            <dl className="divide-y divide-[#EAEAEA] text-sm">
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#666666]">Hostname</dt>
                <dd className="font-mono text-xs">{server.hostname}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#666666]">Public IPv4</dt>
                <dd className="font-mono text-xs">{server.publicIp}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#666666]">Operating System</dt>
                <dd>{server.os}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#666666]">Datacenter</dt>
                <dd>{server.location}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#666666]">Compute</dt>
                <dd>
                  {server.vcpu} vCPU • {server.ramGb} GB RAM
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#666666]">NVMe Disk</dt>
                <dd>
                  {server.diskUsedGb} / {server.diskGb} GB
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#111111]">
              Live Resource Snapshot
            </h2>
            {[
              { label: "CPU Utilization", pct: server.cpuPercent },
              { label: "Memory Usage", pct: server.ramPercent },
              {
                label: "NVMe Disk Allocation",
                pct: Math.round((server.diskUsedGb / server.diskGb) * 100),
              },
              {
                label: `Bandwidth (${server.bandwidthUsedGb} GB / ${server.bandwidthTb} TB)`,
                pct: Math.round(
                  (server.bandwidthUsedGb / (server.bandwidthTb * 1024)) * 100
                ),
              },
            ].map((item) => (
              <div key={item.label} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#666666]">{item.label}</span>
                  <span className="font-medium text-[#111111]">{item.pct}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#EFEFEF] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#111111]"
                    style={{ width: `${Math.min(100, item.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
        </div>
      )}

      {tab === "power" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 max-w-2xl space-y-6">
          {!vpsIntegrated || !caps.power ? (
            <p className="text-xs text-[#666666]">
              Power controls are unavailable until a VPS hypervisor provider with
              power API support is integrated.
            </p>
          ) : (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() =>
                  runAction({ action: "vps.power", vpsId: server.id, command: "start" })
                }
                className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" /> Start
              </button>
              <button
                type="button"
                onClick={() => setConfirmCmd("restart")}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-lg border border-[#EAEAEA] bg-white text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" /> Restart
              </button>
              <button
                type="button"
                onClick={() => setConfirmCmd("stop")}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-lg border border-red-200 bg-red-50 text-[#dc2626] text-xs font-medium hover:bg-red-100 cursor-pointer"
              >
                <Power className="w-3.5 h-3.5" /> Stop Server
              </button>
            </div>
          )}

          {vpsIntegrated && caps.osReinstall && (
            <div className="pt-5 border-t border-[#EAEAEA] space-y-3">
              <h3 className="text-sm font-semibold text-[#111111]">
                Reinstall Operating System
              </h3>
              <p className="text-xs text-[#666666]">
                Reinstalling the OS formats the primary NVMe volume and erases all
                data on the instance.
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <select
                  value={reinstallOs}
                  onChange={(e) => setReinstallOs(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm bg-white"
                >
                  <option>Ubuntu 24.04 LTS</option>
                  <option>Ubuntu 22.04 LTS</option>
                  <option>Debian 12 Bookworm</option>
                  <option>Rocky Linux 9</option>
                </select>
                <button
                  type="button"
                  onClick={() => setConfirmCmd("reinstall")}
                  className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#dc2626] text-white text-xs font-medium hover:bg-[#b91c1c] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Reinstall OS
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "network" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 max-w-2xl space-y-5">
          <dl className="divide-y divide-[#EAEAEA] text-sm">
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">Primary IPv4</dt>
              <dd className="font-mono text-xs">{server.publicIp}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">Additional IPs / IPv6</dt>
              <dd className="font-mono text-xs">
                {server.additionalIps.length > 0
                  ? server.additionalIps.join(", ")
                  : "None assigned"}
              </dd>
            </div>
          </dl>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction({
                action: "vps.updateRdns",
                vpsId: server.id,
                reverseDns: rdnsInput,
              });
            }}
            className="pt-4 border-t border-[#EAEAEA] space-y-3"
          >
            <label className="block text-xs font-medium text-[#666666]">
              Reverse DNS (PTR Record)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={rdnsInput}
                onChange={(e) => setRdnsInput(e.target.value)}
                className="flex-1 h-9 px-3 rounded-lg border border-[#EAEAEA] font-mono text-xs"
              />
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
              >
                Update PTR
              </button>
            </div>
          </form>
        </div>
      )}

      {tab === "access" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 max-w-2xl space-y-5">
          <dl className="divide-y divide-[#EAEAEA] text-sm">
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">SSH Command</dt>
              <dd className="font-mono text-xs">
                ssh {server.sshUser}@{server.publicIp} -p {server.sshPort}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">Username</dt>
              <dd className="font-mono text-xs">{server.sshUser}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">SSH Port</dt>
              <dd className="font-mono text-xs">{server.sshPort}</dd>
            </div>
          </dl>
          <p className="text-xs text-[#777777]">
            For security, existing root passwords are never stored or displayed in
            plain text.
          </p>
          {vpsIntegrated && caps.power && (
            <button
              type="button"
              onClick={() => setConfirmResetRoot(true)}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" /> Reset Root Password
            </button>
          )}
        </div>
      )}

      {tab === "monitoring" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-4">
          {!vpsIntegrated || !caps.monitoring ? (
            <p className="text-xs text-[#666666]">
              Live VPS telemetry is unavailable until a hypervisor monitoring
              provider is integrated. Current snapshot: CPU {server.cpuPercent}%,
              RAM {server.ramPercent}%, Disk {server.diskUsedGb}/{server.diskGb} GB,
              Traffic {server.bandwidthUsedGb} GB.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded-lg border border-[#EAEAEA]">
                <span className="text-xs text-[#666666]">CPU Usage</span>
                <p className="text-lg font-semibold">{server.cpuPercent}%</p>
              </div>
              <div className="p-4 rounded-lg border border-[#EAEAEA]">
                <span className="text-xs text-[#666666]">RAM Usage</span>
                <p className="text-lg font-semibold">{server.ramPercent}%</p>
              </div>
              <div className="p-4 rounded-lg border border-[#EAEAEA]">
                <span className="text-xs text-[#666666]">Disk Capacity</span>
                <p className="text-lg font-semibold">
                  {server.diskUsedGb} / {server.diskGb} GB
                </p>
              </div>
              <div className="p-4 rounded-lg border border-[#EAEAEA]">
                <span className="text-xs text-[#666666]">Network Traffic</span>
                <p className="text-lg font-semibold">{server.bandwidthUsedGb} GB</p>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "backups" && (
        <div className="space-y-4">
          <div className="rounded-lg border border-[#EAEAEA] bg-white p-4 text-xs text-[#666666]">
            Backup schedule: <strong className="text-[#111111]">{server.backupSchedule}</strong>
          </div>
          <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                  <th className="px-4 py-3">Snapshot Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {snapshots.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-[#666666]">
                      No snapshots recorded for this VPS yet.
                    </td>
                  </tr>
                ) : (
                  snapshots.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3 text-xs">{b.createdAt.slice(0, 10)}</td>
                      <td className="px-4 py-3 text-xs">{b.backupType}</td>
                      <td className="px-4 py-3 text-xs">{b.sizeGb} GB</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={b.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmRestoreId(b.id)}
                          className="h-8 px-3 rounded-md border border-[#EAEAEA] text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
                        >
                          Restore Snapshot
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "billing" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 max-w-xl space-y-3 text-sm">
          <div className="flex justify-between py-2 border-b border-[#EAEAEA]">
            <span className="text-[#666666]">Monthly Rate</span>
            <span className="font-semibold">
              {server.priceDzd.toLocaleString("en-US")} DA / month
            </span>
          </div>
          <div className="flex justify-between py-2 border-b border-[#EAEAEA]">
            <span className="text-[#666666]">Next Renewal Date</span>
            <span>{server.renewsAt}</span>
          </div>
          <div className="flex justify-between py-2">
            <span className="text-[#666666]">Subscription Status</span>
            <StatusBadge status={server.status} />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmCmd !== null}
        title={
          confirmCmd === "reinstall"
            ? `Reinstall ${server.name} with ${reinstallOs}?`
            : confirmCmd === "restart"
              ? `Restart ${server.name}?`
              : `Power off ${server.name}?`
        }
        description={
          confirmCmd === "reinstall"
            ? "All files, databases, and configurations on the primary disk will be permanently erased."
            : confirmCmd === "restart"
              ? "Restarting the VPS will briefly interrupt all running services on the server."
              : "Stopping the VPS will immediately terminate all running services until started again."
        }
        confirmLabel={
          confirmCmd === "reinstall"
            ? "Reinstall OS"
            : confirmCmd === "restart"
              ? "Restart Server"
              : "Stop Server"
        }
        destructive
        onCancel={() => setConfirmCmd(null)}
        onConfirm={async () => {
          const cmd = confirmCmd;
          setConfirmCmd(null);
          if (!cmd) return;
          await runAction({
            action: "vps.power",
            vpsId: server.id,
            command: cmd,
            os: cmd === "reinstall" ? reinstallOs : undefined,
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmRestoreId)}
        title="Restore VPS Snapshot?"
        description="Restoring this snapshot will overwrite the current VPS disk state."
        confirmLabel="Restore Snapshot"
        destructive
        onCancel={() => setConfirmRestoreId(null)}
        onConfirm={async () => {
          const id = confirmRestoreId;
          setConfirmRestoreId(null);
          if (!id) return;
          await runAction({ action: "backup.restore", backupId: id });
        }}
      />

      <ConfirmDialog
        open={confirmResetRoot}
        title="Reset Root Password?"
        description="The existing root password will be invalidated immediately. Any automation or sessions using it will lose access until updated."
        confirmLabel="Reset Root Password"
        destructive
        onCancel={() => setConfirmResetRoot(false)}
        onConfirm={async () => {
          setConfirmResetRoot(false);
          await runAction({ action: "vps.resetRootPassword", vpsId: server.id });
        }}
      />
    </div>
  );
}
