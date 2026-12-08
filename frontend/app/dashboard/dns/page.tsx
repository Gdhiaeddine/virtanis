"use client";

import React, { useState } from "react";
import { AlertTriangle, Edit3, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { usePortal } from "../_components/PortalContext";
import {
  ConfirmDialog,
  DashboardLoadingState,
  DataTable,
  PageHeader,
} from "../_components/ui";
import type { DnsRecord, DnsRecordType } from "@/lib/portal-types";

const RECORD_TYPES: DnsRecordType[] = [
  "A",
  "AAAA",
  "CNAME",
  "MX",
  "TXT",
  "SRV",
  "CAA",
];

export default function DnsManagerPage() {
  const { data, loading, runAction } = usePortal();
  const [selectedDomainId, setSelectedDomainId] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [type, setType] = useState<DnsRecordType>("A");
  const [name, setName] = useState("@");
  const [value, setValue] = useState("");
  const [ttl, setTtl] = useState(3600);
  const [priority, setPriority] = useState<number>(10);
  const [confirmDeleteRec, setConfirmDeleteRec] = useState<DnsRecord | null>(
    null
  );

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  const activeDomainId = selectedDomainId || data.domains[0]?.id || "";
  const activeDomain = data.domains.find((d) => d.id === activeDomainId);
  const records = data.dnsRecords.filter(
    (r) => r.domainId === activeDomainId
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDomainId) return;
    if (editingId) {
      const ok = await runAction({
        action: "dns.update",
        recordId: editingId,
        type,
        name,
        value,
        ttl,
        priority: type === "MX" || type === "SRV" ? priority : undefined,
      });
      if (ok) {
        setEditingId(null);
        setName("@");
        setValue("");
      }
    } else {
      const ok = await runAction({
        action: "dns.add",
        domainId: activeDomainId,
        type,
        name,
        value,
        ttl,
        priority: type === "MX" || type === "SRV" ? priority : undefined,
      });
      if (ok) {
        setName("@");
        setValue("");
      }
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="DNS Manager"
        subtitle="Configure authoritative DNS zone records for your domains."
        showDemoBadge={data.dnsRecords.some((r) => r.isDemo)}
        actions={
          <select
            value={activeDomainId}
            onChange={(e) => {
              setSelectedDomainId(e.target.value);
              setEditingId(null);
            }}
            className="h-9 px-3 rounded-lg border border-[#EAEAEA] bg-white text-sm font-mono font-medium"
          >
            {data.domains.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        }
      />

      <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          DNS changes typically propagate within 5–60 minutes depending on TTL.
          Existing MX, SPF, DKIM, and DMARC records are protected from automatic
          deletion to prevent email disruption.
        </span>
      </div>

      {/* Add / Edit Record Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#111111]">
            {editingId
              ? `Edit DNS Record (${activeDomain?.name})`
              : `Add DNS Record (${activeDomain?.name ?? "Select domain"})`}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setName("@");
                setValue("");
              }}
              className="text-xs text-[#666666] hover:text-[#111111] cursor-pointer"
            >
              Cancel edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-[#666666] mb-1">
              Type
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as DnsRecordType)}
              className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm bg-white font-mono"
            >
              {RECORD_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#666666] mb-1">
              Name / Host
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="@ or www"
              className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm font-mono"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[#666666] mb-1">
              Value / Target
            </label>
            <input
              type="text"
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="197.204.88.14"
              className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#666666] mb-1">
              TTL (sec)
            </label>
            <input
              type="number"
              min={60}
              max={86400}
              value={ttl}
              onChange={(e) => setTtl(Number(e.target.value))}
              className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm"
            />
          </div>
          {(type === "MX" || type === "SRV") && (
            <div>
              <label className="block text-xs font-medium text-[#666666] mb-1">
                Priority
              </label>
              <input
                type="number"
                min={0}
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm"
              />
            </div>
          )}
          <button
            type="submit"
            className="h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {editingId ? "Update Record" : "Add Record"}
          </button>
        </div>
      </form>

      <DataTable<DnsRecord>
        rows={records}
        rowKey={(r) => r.id}
        searchPlaceholder="Filter records by host or value..."
        searchFilter={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          r.value.toLowerCase().includes(q) ||
          r.type.toLowerCase().includes(q)
        }
        filterOptions={RECORD_TYPES}
        filterFn={(r, val) => r.type === val}
        emptyMessage="No DNS records for this domain."
        columns={[
          {
            key: "type",
            header: "Type",
            sortValue: (r) => r.type,
            render: (r) => (
              <span className="px-2 py-0.5 rounded border border-[#EAEAEA] bg-[#FAFAFA] font-mono text-xs font-semibold">
                {r.type}
              </span>
            ),
          },
          {
            key: "name",
            header: "Name",
            render: (r) => <span className="font-mono text-xs">{r.name}</span>,
          },
          {
            key: "value",
            header: "Value",
            render: (r) => (
              <div className="flex items-center gap-2 max-w-md">
                <span className="font-mono text-xs truncate">{r.value}</span>
                {r.protected && (
                  <span
                    title="Mail / Security record"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-100 text-[10px] text-[#555555] shrink-0"
                  >
                    <ShieldAlert className="w-3 h-3" /> Mail/Auth
                  </span>
                )}
              </div>
            ),
          },
          {
            key: "ttl",
            header: "TTL",
            render: (r) => (
              <span className="text-xs text-[#666666]">{r.ttl}s</span>
            ),
          },
          {
            key: "priority",
            header: "Priority",
            render: (r) => (
              <span className="text-xs text-[#666666]">
                {r.priority ?? "—"}
              </span>
            ),
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (r) => (
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(r.id);
                    setType(r.type);
                    setName(r.name);
                    setValue(r.value);
                    setTtl(r.ttl);
                    setPriority(r.priority ?? 10);
                  }}
                  className="text-xs font-medium text-[#111111] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteRec(r)}
                  className="text-xs font-medium text-[#dc2626] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
              </div>
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteRec)}
        title={`Delete ${confirmDeleteRec?.type ?? ""} DNS Record?`}
        description={
          confirmDeleteRec?.protected
            ? `Warning: ${confirmDeleteRec.name} (${confirmDeleteRec.type}) is a mail/authentication record. Deleting it may break email delivery.`
            : `Are you sure you want to delete ${confirmDeleteRec?.name} -> ${confirmDeleteRec?.value}?`
        }
        confirmLabel="Delete Record"
        destructive
        onCancel={() => setConfirmDeleteRec(null)}
        onConfirm={async () => {
          const rec = confirmDeleteRec;
          setConfirmDeleteRec(null);
          if (!rec) return;
          await runAction({ action: "dns.delete", recordId: rec.id });
        }}
      />
    </div>
  );
}
