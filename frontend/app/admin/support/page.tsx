"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, Clock, MessageCircle } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import {
  AdminBadge,
  AdminDataTable,
  AdminLoadingState,
  AdminPageHeader,
  AdminStatCard,
} from "../_components/ui";
import type { AdminTicket } from "@/lib/admin-types";

export default function AdminSupportTicketsPage() {
  const { data, loading } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Support Tickets" subtitle="Respond to customer support requests, assign staff, and track SLA targets." />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <AdminStatCard label="Open Tickets" value={data.tickets.filter((t) => t.status === "Open").length} icon={MessageCircle} />
        <AdminStatCard label="Pending" value={data.tickets.filter((t) => t.status === "Pending").length} icon={Clock} />
        <AdminStatCard label="High Priority" value={data.tickets.filter((t) => t.priority === "High" || t.priority === "Urgent").length} icon={MessageCircle} />
        <AdminStatCard label="Answered / Closed" value={data.tickets.filter((t) => t.status === "Answered" || t.status === "Closed").length} icon={CheckCircle2} />
      </div>

      <AdminDataTable<AdminTicket>
        rows={data.tickets}
        rowKey={(t) => t.id}
        searchPlaceholder="Search tickets..."
        searchFilter={(t, q) => t.ticketNumber.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q) || t.customerName.toLowerCase().includes(q)}
        filterOptions={["Open", "Pending", "Answered", "Closed"]}
        filterFn={(t, v) => t.status === v}
        columns={[
          { key: "ticketNumber", header: "Ticket #", render: (t) => <Link href={`/admin/support/${t.id}`} className="font-mono font-semibold hover:text-[#dc2626]">{t.ticketNumber}</Link> },
          { key: "customerName", header: "Customer", render: (t) => <span>{t.customerName}</span> },
          { key: "subject", header: "Subject", render: (t) => <Link href={`/admin/support/${t.id}`} className="font-medium hover:text-[#dc2626]">{t.subject}</Link> },
          { key: "department", header: "Department", render: (t) => <span>{t.department}</span> },
          { key: "assignedStaff", header: "Assigned", render: (t) => <span>{t.assignedStaff}</span> },
          { key: "priority", header: "Priority", render: (t) => <span>{t.priority}</span> },
          { key: "status", header: "Status", render: (t) => <AdminBadge status={t.status} /> },
        ]}
      />
    </div>
  );
}
