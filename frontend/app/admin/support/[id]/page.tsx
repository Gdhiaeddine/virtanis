"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Lock, Send } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminConfirmDialog, AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminTicketDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, runAction } = useAdmin();
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<"staff" | "internal_note">("staff");
  const [confirmClose, setConfirmClose] = useState(false);

  if (loading) return <AdminLoadingState />;
  const ticket = data?.tickets.find((t) => t.id === params.id);
  if (!data || !ticket) {
    return <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center text-sm text-[#666666]">Ticket not found.</div>;
  }

  return (
    <div className="space-y-5">
      <Link href="/admin/support" className="inline-flex items-center gap-1.5 text-xs text-[#666666] hover:text-[#111111]">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Support Tickets
      </Link>

      <AdminPageHeader
        title={`${ticket.ticketNumber} — ${ticket.subject}`}
        subtitle={`${ticket.customerName} • ${ticket.department} • Priority: ${ticket.priority}`}
        actions={
          <div className="flex items-center gap-2">
            <AdminBadge status={ticket.status} />
            {ticket.status !== "Closed" ? (
              <button type="button" onClick={() => setConfirmClose(true)} className="h-8 px-3 rounded border border-[#EAEAEA] bg-white text-xs cursor-pointer">
                Close Ticket
              </button>
            ) : (
              <button type="button" onClick={() => runAction({ action: "ticket.setStatus", ticketId: ticket.id, status: "Open" })} className="h-8 px-3 rounded border border-[#EAEAEA] bg-white text-xs cursor-pointer">
                Reopen
              </button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          {ticket.messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-lg border p-4 space-y-1.5 text-xs ${
                m.kind === "internal_note"
                  ? "border-amber-200 bg-amber-50/70"
                  : m.kind === "staff"
                    ? "border-[#111111]/20 bg-white"
                    : "border-[#EAEAEA] bg-[#FAFAFA]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5">
                  {m.kind === "internal_note" && <Lock className="w-3 h-3 text-amber-800" />}
                  {m.author}
                </span>
                <span className="text-[#777777]">{m.createdAt.slice(0, 16).replace("T", " ")}</span>
              </div>
              <p className="text-sm text-[#111111] whitespace-pre-wrap">{m.body}</p>
            </div>
          ))}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await runAction({ action: "ticket.reply", ticketId: ticket.id, body, kind });
              if (ok) setBody("");
            }}
            className="rounded-lg border border-[#EAEAEA] bg-white p-4 space-y-3"
          >
            <div className="flex items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                <input type="radio" checked={kind === "staff"} onChange={() => setKind("staff")} />
                Public Staff Reply
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium text-amber-900">
                <input type="radio" checked={kind === "internal_note"} onChange={() => setKind("internal_note")} />
                Internal Staff Note (Hidden from customer)
              </label>
            </div>
            <textarea
              required
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={kind === "internal_note" ? "Add private staff note..." : "Write reply to customer..."}
              className="w-full p-2.5 rounded border border-[#EAEAEA] text-xs"
            />
            <button type="submit" className="inline-flex items-center gap-1.5 h-8 px-4 rounded bg-[#111111] text-white text-xs font-medium cursor-pointer">
              <Send className="w-3 h-3" /> {kind === "internal_note" ? "Save Internal Note" : "Send Reply"}
            </button>
          </form>
        </div>

        <aside className="lg:col-span-4 rounded-lg border border-[#EAEAEA] bg-white p-5 h-fit space-y-3 text-xs">
          <h3 className="font-semibold text-sm">Ticket Context</h3>
          <dl className="divide-y divide-[#EAEAEA]">
            <div className="py-2 flex justify-between"><dt className="text-[#666666]">Customer</dt><dd><Link href={`/admin/customers/${ticket.customerId}`} className="font-medium hover:text-[#dc2626]">{ticket.customerName}</Link></dd></div>
            <div className="py-2 flex justify-between"><dt className="text-[#666666]">Related Service</dt><dd>{ticket.relatedService}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-[#666666]">Assigned Staff</dt><dd>{ticket.assignedStaff}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-[#666666]">Department</dt><dd>{ticket.department}</dd></div>
            <div className="py-2 flex justify-between"><dt className="text-[#666666]">Priority</dt><dd>{ticket.priority}</dd></div>
          </dl>
        </aside>
      </div>

      <AdminConfirmDialog
        open={confirmClose}
        title={`Close Ticket ${ticket.ticketNumber}?`}
        description="Closing this ticket prevents the customer from replying. You can reopen it later if needed."
        confirmLabel="Close Ticket"
        destructive
        onCancel={() => setConfirmClose(false)}
        onConfirm={async () => {
          setConfirmClose(false);
          await runAction({ action: "ticket.setStatus", ticketId: ticket.id, status: "Closed" });
        }}
      />
    </div>
  );
}
