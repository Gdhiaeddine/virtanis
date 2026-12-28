"use client";

import React from "react";
import { Activity, AlertTriangle, CheckCircle2, Server, Wrench } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminLoadingState, AdminPageHeader, AdminStatCard } from "../../_components/ui";

export default function AdminServerMonitoringPage() {
  const { data, loading } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const online = data.servers.filter((s) => s.status === "Online").length;
  const offline = data.servers.filter((s) => s.status === "Offline").length;
  const maint = data.servers.filter((s) => s.status === "Maintenance").length;
  const errors = data.provisioningJobs.filter((j) => j.status === "Failed").length;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Server Monitoring"
        subtitle="Real-time node telemetry. Metrics unavailable from external suppliers are marked Not available."
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <AdminStatCard label="Online Servers" value={online} icon={CheckCircle2} />
        <AdminStatCard label="Offline Servers" value={offline} icon={AlertTriangle} />
        <AdminStatCard label="In Maintenance" value={maint} icon={Wrench} />
        <AdminStatCard label="Hosted Accounts" value={data.servers.reduce((s, x) => s + x.activeServices, 0)} icon={Server} />
        <AdminStatCard label="Provisioning Errors" value={errors} icon={Activity} />
      </div>

      <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[10px] uppercase text-[#666666]">
              <th className="px-4 py-3">Server</th>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">CPU</th>
              <th className="px-4 py-3">RAM</th>
              <th className="px-4 py-3">Storage</th>
              <th className="px-4 py-3">I/O</th>
              <th className="px-4 py-3">Entry Processes</th>
              <th className="px-4 py-3">Last Check</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {data.servers.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-mono font-semibold">{s.name}</td>
                <td className="px-4 py-3">{s.providerName}</td>
                <td className="px-4 py-3"><AdminBadge status={s.status} /></td>
                <td className="px-4 py-3">{s.cpuPercent !== null ? `${s.cpuPercent}%` : "Not available"}</td>
                <td className="px-4 py-3">{s.ramPercent !== null ? `${s.ramPercent}%` : "Not available"}</td>
                <td className="px-4 py-3">{s.storagePercent !== null ? `${s.storagePercent}%` : "Not available"}</td>
                <td className="px-4 py-3 text-[#777777]">Not available</td>
                <td className="px-4 py-3 text-[#777777]">Not available</td>
                <td className="px-4 py-3 text-[#666666]">{s.lastCheck ? s.lastCheck.slice(0, 16).replace("T", " ") : "Never"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
