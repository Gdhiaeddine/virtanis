"use client";

import React from "react";
import { Play } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { usePermissions } from "../../_components/usePermissions";
import { AdminBadge, AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminAutomatedTasksPage() {
  const { data, loading, runAction } = useAdmin();
  const { can } = usePermissions();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const canToggleTask = can("task.toggle");
  const canRunTask = can("task.runNow");

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Automated Tasks" subtitle="Manage recurring cron jobs for backups, renewals, suspensions, and provider sync." />
      <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[10px] uppercase text-[#666666]">
              <th className="px-4 py-3">Task Name</th>
              <th className="px-4 py-3">Frequency</th>
              <th className="px-4 py-3">Last Execution</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {data.tasks.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-3 font-medium">{t.name}</td>
                <td className="px-4 py-3 text-[#666666]">{t.frequency}</td>
                <td className="px-4 py-3 text-[#666666]">{t.lastExecution.slice(0, 16).replace("T", " ")}</td>
                <td className="px-4 py-3"><AdminBadge status={t.enabled ? t.status : "Inactive"} /></td>
                <td className="px-4 py-3 text-right space-x-2">
                  {canToggleTask && (
                    <button type="button" onClick={() => runAction({ action: "task.toggle", taskId: t.id })} className="text-xs hover:underline cursor-pointer">
                      {t.enabled ? "Disable" : "Enable"}
                    </button>
                  )}
                  {canRunTask && (
                    <button type="button" onClick={() => runAction({ action: "task.runNow", taskId: t.id })} className="inline-flex items-center gap-1 h-7 px-2.5 rounded bg-[#111111] text-white text-xs cursor-pointer">
                      <Play className="w-3 h-3" /> Run Now
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
