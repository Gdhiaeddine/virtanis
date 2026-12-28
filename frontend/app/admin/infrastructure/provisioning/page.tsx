"use client";

import React, { useState } from "react";
import { History, RefreshCw, XCircle } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminConfirmDialog, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../../_components/ui";
import { API_BASE } from "@/lib/api-client";
import type { ProvisioningJob } from "@/lib/admin-types";

export default function AdminProvisioningQueuePage() {
  const { data, loading, refresh, showToast } = useAdmin();
  const [confirmRetry, setConfirmRetry] = useState<ProvisioningJob | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<ProvisioningJob | null>(null);
  const [historyJob, setHistoryJob] = useState<{
    id: string;
    attempts: { attemptNumber: number; status: string; errorMessage?: string | null; createdAt?: string }[];
  } | null>(null);
  const [reconciling, setReconciling] = useState(false);

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const callProvisioningApi = async (path: string, method: "GET" | "POST") => {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: "include",
      headers: { "Content-Type": "application/json" },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        (body as { message?: string; error?: string }).message ||
          (body as { error?: string }).error ||
          "Provisioning API request failed"
      );
    }
    return body;
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Provisioning Queue"
        subtitle="Idempotent automated provisioning jobs across hosting panels, Proxmox, and domain registrars."
        actions={
          <button
            type="button"
            disabled={reconciling}
            onClick={async () => {
              setReconciling(true);
              try {
                await callProvisioningApi("/api/admin/provisioning/reconcile", "POST");
                showToast("Provisioning reconciliation completed.");
                await refresh();
              } catch (err) {
                showToast(
                  err instanceof Error ? err.message : "Reconciliation failed",
                  "error"
                );
              } finally {
                setReconciling(false);
              }
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded bg-[#111111] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {reconciling ? "Reconciling..." : "Reconcile Queue"}
          </button>
        }
      />

      <AdminDataTable<ProvisioningJob>
        rows={data.provisioningJobs}
        rowKey={(j) => j.id}
        searchPlaceholder="Search jobs by ID, order, or customer..."
        searchFilter={(j, q) => j.id.toLowerCase().includes(q) || j.orderId.toLowerCase().includes(q) || j.customerName.toLowerCase().includes(q)}
        filterOptions={["Queued", "Processing", "Completed", "Failed", "Retrying", "Cancelled"]}
        filterFn={(j, v) => j.status === v}
        exportFileName="virtanis-provisioning-jobs"
        columns={[
          { key: "id", header: "Job ID", sortValue: (j) => j.id, render: (j) => <span className="font-mono font-semibold">{j.id}</span> },
          { key: "customerName", header: "Customer", sortValue: (j) => j.customerName, render: (j) => <span>{j.customerName}</span> },
          { key: "orderId", header: "Order", sortValue: (j) => j.orderId, render: (j) => <span className="font-mono">{j.orderId}</span> },
          { key: "serviceName", header: "Service", sortValue: (j) => j.serviceName, render: (j) => <span>{j.serviceName}</span> },
          { key: "operation", header: "Operation", sortValue: (j) => j.operation, render: (j) => <span className="font-mono text-[11px]">{j.operation}</span> },
          { key: "attempts", header: "Attempts", sortValue: (j) => j.attempts, render: (j) => <span>{j.attempts}</span> },
          { key: "status", header: "Status", sortValue: (j) => j.status, render: (j) => <AdminBadge status={j.status} /> },
          {
            key: "providerResponse",
            header: "Response / Error",
            sortValue: (j) => j.errorMessage || j.providerResponse || "",
            render: (j) => (
              <span className="text-[11px] text-[#666666]">
                {(j.errorMessage || j.providerResponse || "—").slice(0, 32)}
              </span>
            ),
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (j) => (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = (await callProvisioningApi(
                        `/api/admin/provisioning/jobs/${encodeURIComponent(j.id)}/history`,
                        "GET"
                      )) as { attempts?: typeof historyJob extends null ? never : NonNullable<typeof historyJob>["attempts"] };
                      setHistoryJob({ id: j.id, attempts: res.attempts ?? [] });
                    } catch (err) {
                      showToast(
                        err instanceof Error ? err.message : "Failed to load history",
                        "error"
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1 h-7 px-2 rounded border border-[#EAEAEA] text-xs hover:bg-[#FAFAFA] cursor-pointer"
                >
                  <History className="w-3 h-3" /> History
                </button>
                {j.status === "Failed" && (
                  <button
                    type="button"
                    onClick={() => setConfirmRetry(j)}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded bg-[#111111] text-white text-xs cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Retry
                  </button>
                )}
                {(j.status === "Queued" || j.status === "Failed" || j.status === "Retrying") && (
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(j)}
                    className="inline-flex items-center gap-1 h-7 px-2 rounded border border-red-200 bg-red-50 text-[#dc2626] text-xs cursor-pointer"
                  >
                    <XCircle className="w-3 h-3" /> Cancel
                  </button>
                )}
              </div>
            ),
          },
        ]}
      />

      {historyJob && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm">Attempt History — {historyJob.id}</h3>
            <button type="button" onClick={() => setHistoryJob(null)} className="text-[#666666] hover:text-[#111111] cursor-pointer">
              Close
            </button>
          </div>
          {historyJob.attempts.length === 0 ? (
            <p className="text-[#666666]">No recorded attempt rows for this job.</p>
          ) : (
            <div className="divide-y divide-[#EAEAEA]">
              {historyJob.attempts.map((a, idx) => (
                <div key={idx} className="py-2 flex justify-between gap-4">
                  <span>Attempt #{a.attemptNumber} — {a.status}</span>
                  <span className="text-[#666666] truncate">{a.errorMessage || "OK"}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <AdminConfirmDialog
        open={Boolean(confirmRetry)}
        title={`Retry Provisioning Job ${confirmRetry?.id ?? ""}?`}
        description={`This re-runs "${confirmRetry?.operation ?? "provisioning"}" for ${confirmRetry?.serviceName ?? "the service"} (${confirmRetry?.customerName ?? "customer"}).`}
        confirmLabel="Retry Job"
        destructive
        onCancel={() => setConfirmRetry(null)}
        onConfirm={async () => {
          const target = confirmRetry;
          setConfirmRetry(null);
          if (!target) return;
          try {
            await callProvisioningApi(
              `/api/admin/provisioning/jobs/${encodeURIComponent(target.id)}/retry`,
              "POST"
            );
            showToast(`Provisioning job ${target.id} re-queued.`);
            await refresh();
          } catch (err) {
            showToast(err instanceof Error ? err.message : "Retry failed", "error");
          }
        }}
      />

      <AdminConfirmDialog
        open={Boolean(confirmCancel)}
        title={`Cancel Provisioning Job ${confirmCancel?.id ?? ""}?`}
        description="Cancelling stops further automated retries for this job."
        confirmLabel="Cancel Job"
        destructive
        onCancel={() => setConfirmCancel(null)}
        onConfirm={async () => {
          const target = confirmCancel;
          setConfirmCancel(null);
          if (!target) return;
          try {
            await callProvisioningApi(
              `/api/admin/provisioning/jobs/${encodeURIComponent(target.id)}/cancel`,
              "POST"
            );
            showToast(`Provisioning job ${target.id} cancelled.`);
            await refresh();
          } catch (err) {
            showToast(err instanceof Error ? err.message : "Cancel failed", "error");
          }
        }}
      />
    </div>
  );
}
