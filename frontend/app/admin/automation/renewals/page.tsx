"use client";

import React from "react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../../_components/ui";
import type { AdminService } from "@/lib/admin-types";

export default function AdminRenewalsPage() {
  const { data, loading, runAction } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Renewals Management"
        subtitle="Track upcoming service renewals, send reminders, or trigger manual renewal invoices."
      />
      <AdminDataTable<AdminService>
        rows={data.services}
        rowKey={(s) => s.id}
        searchPlaceholder="Search renewals..."
        searchFilter={(s, q) => s.name.toLowerCase().includes(q) || s.customerName.toLowerCase().includes(q) || s.domainOrHost.toLowerCase().includes(q)}
        columns={[
          { key: "customerName", header: "Customer", render: (s) => <span className="font-medium">{s.customerName}</span> },
          { key: "name", header: "Service", render: (s) => <span>{s.name} ({s.domainOrHost})</span> },
          { key: "nextDueDate", header: "Expiration Date", sortValue: (s) => s.nextDueDate, render: (s) => <span>{s.nextDueDate}</span> },
          { key: "sellingPriceDzd", header: "Renewal Price", render: (s) => <span>{s.sellingPriceDzd.toLocaleString("en-US")} DA</span> },
          { key: "status", header: "Status", render: (s) => <AdminBadge status={s.status} /> },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (s) => (
              <div className="inline-flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    runAction({
                      action: "automation.sendRenewalReminder",
                      serviceId: s.id,
                    })
                  }
                  className="text-xs font-medium hover:underline cursor-pointer"
                >
                  Send Reminder
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runAction({
                      action: "automation.generateRenewalInvoice",
                      serviceId: s.id,
                    })
                  }
                  className="text-xs text-[#dc2626] hover:underline cursor-pointer"
                >
                  Generate Invoice
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
