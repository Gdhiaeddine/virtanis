"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Paperclip, Send } from "lucide-react";
import { usePortal } from "../../_components/PortalContext";
import {
  ConfirmDialog,
  DashboardLoadingState,
  PageHeader,
  StatusBadge,
} from "../../_components/ui";

export default function TicketDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, runAction } = usePortal();
  const [replyText, setReplyText] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);

  if (loading) return <DashboardLoadingState />;
  const ticket = data?.tickets.find((t) => t.id === params.id);

  if (!data || !ticket) {
    return (
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center space-y-3">
        <p className="text-sm text-[#666666]">Support ticket not found.</p>
        <Link
          href="/dashboard/support"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#111111]"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Support Tickets
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <Link
        href="/dashboard/support"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#666666] hover:text-[#111111]"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Support Tickets
      </Link>

      <PageHeader
        title={`${ticket.ticketNumber} — ${ticket.subject}`}
        subtitle={`${ticket.department} • Priority: ${ticket.priority}${
          ticket.relatedService ? ` • ${ticket.relatedService}` : ""
        }`}
        showDemoBadge={ticket.isDemo}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={ticket.status} />
            {ticket.status !== "Closed" && (
              <button
                type="button"
                onClick={() => setConfirmClose(true)}
                className="h-8 px-3 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
              >
                Close Ticket
              </button>
            )}
          </div>
        }
      />

      {/* Conversation Thread */}
      <div className="space-y-4">
        {ticket.replies.map((rep) => {
          const isSupport = rep.authorRole === "support";
          return (
            <div
              key={rep.id}
              className={`rounded-lg border p-5 space-y-2 ${
                isSupport
                  ? "border-[#111111]/20 bg-white"
                  : "border-[#EAEAEA] bg-[#FAFAFA]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#111111]">
                  {rep.authorName}{" "}
                  <span className="font-normal text-[#666666]">
                    ({isSupport ? "Virtanis Support" : "Customer"})
                  </span>
                </span>
                <span className="text-[#888888]">
                  {rep.createdAt.slice(0, 16).replace("T", " ")}
                </span>
              </div>
              <p className="text-sm text-[#111111] whitespace-pre-wrap leading-relaxed">
                {rep.message}
              </p>
              {rep.attachmentName && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#EAEAEA] bg-white text-xs text-[#666666]">
                  <Paperclip className="w-3 h-3" /> {rep.attachmentName}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Reply Composer */}
      {ticket.status !== "Closed" && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await runAction({
              action: "ticket.reply",
              ticketId: ticket.id,
              message: replyText,
              attachmentName,
            });
            if (ok) {
              setReplyText("");
              setAttachmentName("");
            }
          }}
          className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3"
        >
          <label className="block text-xs font-semibold text-[#111111]">
            Add Reply
          </label>
          <textarea
            required
            rows={4}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Write your response to our engineering team..."
            className="w-full p-3 rounded-lg border border-[#EAEAEA] text-sm"
          />
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <input
              type="file"
              onChange={(e) =>
                setAttachmentName(e.target.files?.[0]?.name ?? "")
              }
              className="text-xs text-[#666666]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" /> Reply
            </button>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={confirmClose}
        title="Close This Support Ticket?"
        description="Closed tickets stop accepting replies. You can open a new ticket if you need further help."
        confirmLabel="Close Ticket"
        destructive
        onCancel={() => setConfirmClose(false)}
        onConfirm={async () => {
          setConfirmClose(false);
          await runAction({ action: "ticket.close", ticketId: ticket.id });
        }}
      />
    </div>
  );
}
