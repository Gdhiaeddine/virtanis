"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, MessageCircle, Plus, X } from "lucide-react";
import { usePortal } from "../_components/PortalContext";
import {
  DashboardLoadingState,
  DataTable,
  PageHeader,
  StatCard,
  StatusBadge,
} from "../_components/ui";
import type {
  TicketDepartment,
  TicketPriority,
  TicketRecord,
} from "@/lib/portal-types";

export default function SupportTicketsPage() {
  const { data, loading, runAction } = usePortal();
  const [showCreate, setShowCreate] = useState(false);
  const [subject, setSubject] = useState("");
  const [department, setDepartment] =
    useState<TicketDepartment>("Technical Support");
  const [relatedService, setRelatedService] = useState("");
  const [priority, setPriority] = useState<TicketPriority>("Normal");
  const [message, setMessage] = useState("");
  const [attachmentName, setAttachmentName] = useState("");

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  const openCount = data.tickets.filter((t) => t.status === "Open").length;
  const waitingCount = data.tickets.filter(
    (t) => t.status === "Waiting for Customer"
  ).length;
  const answeredCount = data.tickets.filter(
    (t) => t.status === "Answered"
  ).length;
  const closedCount = data.tickets.filter((t) => t.status === "Closed").length;

  const serviceOptions = [
    ...data.hosting.map((h) => `${h.planName} (${h.primaryDomain})`),
    ...data.vps.map((v) => `${v.name} (${v.hostname})`),
    ...data.domains.map((d) => d.name),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support Tickets"
        subtitle="Contact Virtanis technical support, billing, and infrastructure engineers."
        showDemoBadge={data.tickets.some((t) => t.isDemo)}
        actions={
          <button
            type="button"
            onClick={() => setShowCreate((s) => !s)}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-sm font-medium hover:bg-zinc-800 cursor-pointer"
          >
            {showCreate ? (
              <>
                <X className="w-4 h-4" /> Cancel
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 text-[#ef4444]" /> Open New Ticket
              </>
            )}
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Open Tickets" value={openCount} icon={MessageCircle} />
        <StatCard
          label="Waiting for Customer"
          value={waitingCount}
          icon={Clock}
        />
        <StatCard label="Answered" value={answeredCount} icon={CheckCircle2} />
        <StatCard label="Closed" value={closedCount} icon={CheckCircle2} />
      </div>

      {showCreate && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await runAction({
              action: "ticket.create",
              subject,
              department,
              relatedService,
              priority,
              message,
              attachmentName,
            });
            if (ok) {
              setSubject("");
              setMessage("");
              setAttachmentName("");
              setShowCreate(false);
            }
          }}
          className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-4"
        >
          <h2 className="text-sm font-semibold text-[#111111]">
            Open New Support Ticket
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#666666] mb-1">
                Subject
              </label>
              <input
                type="text"
                required
                placeholder="Brief summary of the issue"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#666666] mb-1">
                Department
              </label>
              <select
                value={department}
                onChange={(e) =>
                  setDepartment(e.target.value as TicketDepartment)
                }
                className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm bg-white"
              >
                <option>Technical Support</option>
                <option>Billing</option>
                <option>Domains</option>
                <option>VPS</option>
                <option>Sales</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#666666] mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
                className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm bg-white"
              >
                <option>Low</option>
                <option>Normal</option>
                <option>High</option>
                <option>Urgent</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#666666] mb-1">
                Related Service (Optional)
              </label>
              <select
                value={relatedService}
                onChange={(e) => setRelatedService(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm bg-white"
              >
                <option value="">None / General Inquiry</option>
                {serviceOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#666666] mb-1">
                File Attachment (Optional)
              </label>
              <input
                type="file"
                onChange={(e) =>
                  setAttachmentName(e.target.files?.[0]?.name ?? "")
                }
                className="text-xs text-[#666666] pt-1.5"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#666666] mb-1">
              Message
            </label>
            <textarea
              required
              rows={4}
              placeholder="Describe the issue, affected domain/IP, or error logs..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-3 rounded-lg border border-[#EAEAEA] text-sm"
            />
          </div>

          <button
            type="submit"
            className="h-9 px-5 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
          >
            Submit Support Ticket
          </button>
        </form>
      )}

      <DataTable<TicketRecord>
        rows={data.tickets}
        rowKey={(t) => t.id}
        searchPlaceholder="Search tickets by number or subject..."
        searchFilter={(t, q) =>
          t.ticketNumber.toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q) ||
          t.department.toLowerCase().includes(q)
        }
        filterOptions={["Open", "Waiting for Customer", "Answered", "Closed"]}
        filterFn={(t, v) => t.status === v}
        columns={[
          {
            key: "ticketNumber",
            header: "Ticket #",
            render: (t) => (
              <Link
                href={`/dashboard/support/${t.id}`}
                className="font-mono text-xs font-semibold text-[#111111] hover:text-[#dc2626]"
              >
                {t.ticketNumber}
              </Link>
            ),
          },
          {
            key: "subject",
            header: "Subject",
            render: (t) => (
              <Link
                href={`/dashboard/support/${t.id}`}
                className="font-medium text-[#111111] hover:text-[#dc2626]"
              >
                {t.subject}
              </Link>
            ),
          },
          {
            key: "department",
            header: "Department",
            render: (t) => (
              <span className="text-xs text-[#666666]">{t.department}</span>
            ),
          },
          {
            key: "priority",
            header: "Priority",
            render: (t) => <span className="text-xs">{t.priority}</span>,
          },
          {
            key: "createdAt",
            header: "Created",
            sortValue: (t) => t.createdAt,
            render: (t) => (
              <span className="text-xs text-[#666666]">
                {t.createdAt.slice(0, 10)}
              </span>
            ),
          },
          {
            key: "updatedAt",
            header: "Last Update",
            render: (t) => (
              <span className="text-xs text-[#666666]">
                {t.updatedAt.slice(0, 10)}
              </span>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (t) => <StatusBadge status={t.status} />,
          },
        ]}
      />
    </div>
  );
}
