"use client";

import React, { useState } from "react";
import { ExternalLink, Info, KeyRound, Mail, Plus, Trash2 } from "lucide-react";
import { usePortal } from "../_components/PortalContext";
import {
  ConfirmDialog,
  DashboardLoadingState,
  DataTable,
  PageHeader,
  StatusBadge,
} from "../_components/ui";
import type { EmailMailbox } from "@/lib/portal-types";

export default function EmailServicesPage() {
  const { data, loading, runAction, showToast } = usePortal();
  const [selectedHostingId, setSelectedHostingId] = useState("");
  const [localPart, setLocalPart] = useState("");
  const [quotaMb, setQuotaMb] = useState(1024);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResetId, setConfirmResetId] = useState<string | null>(null);

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  const activeHostingId = selectedHostingId || data.hosting[0]?.id || "";
  const activeHosting = data.hosting.find((h) => h.id === activeHostingId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Email Services"
        subtitle="Manage mailboxes, IMAP/SMTP configuration, and webmail access."
        showDemoBadge={data.mailboxes.some((m) => m.isDemo)}
        actions={
          <a
            href="https://webmail.virtanis.net"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-[#EAEAEA] bg-white text-sm font-medium text-[#111111] hover:bg-[#FAFAFA]"
          >
            Open Webmail <ExternalLink className="w-3.5 h-3.5" />
          </a>
        }
      />

      {/* Create Email + Quota Notice */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!activeHostingId) return;
            const ok = await runAction({
              action: "hosting.createMailbox",
              hostingId: activeHostingId,
              localPart,
              quotaMb,
            });
            if (ok) setLocalPart("");
          }}
          className="lg:col-span-2 rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-[#111111] flex items-center gap-2">
            <Mail className="w-4 h-4" /> Create Email Account
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#666666] mb-1">
                Hosting Domain
              </label>
              <select
                value={activeHostingId}
                onChange={(e) => setSelectedHostingId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm bg-white"
              >
                {data.hosting.map((h) => (
                  <option key={h.id} value={h.id}>
                    @{h.primaryDomain}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#666666] mb-1">
                Mailbox Name
              </label>
              <input
                type="text"
                required
                placeholder="contact"
                value={localPart}
                onChange={(e) => setLocalPart(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#666666] mb-1">
                Quota (MB)
              </label>
              <select
                value={quotaMb}
                onChange={(e) => setQuotaMb(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm bg-white"
              >
                <option value={512}>512 MB</option>
                <option value={1024}>1,024 MB (1 GB)</option>
                <option value={2048}>2,048 MB (2 GB)</option>
              </select>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-xs text-[#666666] flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5" /> Email storage is included within
              your hosting disk quota ({activeHosting?.primaryDomain ?? "plan"}).
            </p>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Create Email
            </button>
          </div>
        </form>

        {/* IMAP/SMTP Configuration Details */}
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#111111]">
            Email Client Configuration
          </h2>
          <dl className="divide-y divide-[#EAEAEA] text-xs">
            <div className="py-2 flex justify-between">
              <dt className="text-[#666666]">IMAP Server</dt>
              <dd className="font-mono">mail.virtanis.net (Port 993)</dd>
            </div>
            <div className="py-2 flex justify-between">
              <dt className="text-[#666666]">SMTP Server</dt>
              <dd className="font-mono">mail.virtanis.net (Port 465)</dd>
            </div>
            <div className="py-2 flex justify-between">
              <dt className="text-[#666666]">Security</dt>
              <dd className="font-medium">SSL / TLS Required</dd>
            </div>
            <div className="py-2 flex justify-between">
              <dt className="text-[#666666]">Authentication</dt>
              <dd>Full email address + password</dd>
            </div>
          </dl>
        </div>
      </div>

      <DataTable<EmailMailbox>
        rows={data.mailboxes}
        rowKey={(m) => m.id}
        searchPlaceholder="Search mailboxes..."
        searchFilter={(m, q) =>
          m.address.toLowerCase().includes(q) ||
          m.domain.toLowerCase().includes(q)
        }
        emptyMessage="No email accounts created yet."
        columns={[
          {
            key: "address",
            header: "Email Address",
            sortValue: (m) => m.address,
            render: (m) => (
              <span className="font-mono text-xs font-medium">{m.address}</span>
            ),
          },
          {
            key: "domain",
            header: "Associated Domain",
            render: (m) => (
              <span className="text-xs text-[#666666]">{m.domain}</span>
            ),
          },
          {
            key: "usage",
            header: "Storage Usage",
            render: (m) => (
              <span className="text-xs">
                {m.usedMb} MB / {m.quotaMb} MB
              </span>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (m) => <StatusBadge status={m.status} />,
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (m) => (
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    showToast(
                      `IMAP: mail.virtanis.net:993 (SSL) • SMTP: mail.virtanis.net:465 (SSL) for ${m.address}`
                    )
                  }
                  className="text-xs text-[#666666] hover:text-[#111111] cursor-pointer"
                >
                  Configure
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetId(m.id)}
                  className="text-xs font-medium text-[#111111] hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <KeyRound className="w-3 h-3" /> Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(m.id)}
                  className="text-xs font-medium text-[#dc2626] hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
              </div>
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteId)}
        title="Delete Email Account?"
        description="Deleting this mailbox permanently removes all stored emails in the inbox."
        confirmLabel="Delete Mailbox"
        destructive
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={async () => {
          const id = confirmDeleteId;
          setConfirmDeleteId(null);
          if (!id) return;
          await runAction({ action: "hosting.deleteMailbox", mailboxId: id });
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmResetId)}
        title="Reset Mailbox Password?"
        description="The current password will stop working immediately. All connected mail clients must be updated with the new password."
        confirmLabel="Reset Password"
        destructive
        onCancel={() => setConfirmResetId(null)}
        onConfirm={async () => {
          const id = confirmResetId;
          setConfirmResetId(null);
          if (!id) return;
          await runAction({ action: "hosting.resetMailboxPassword", mailboxId: id });
        }}
      />
    </div>
  );
}
