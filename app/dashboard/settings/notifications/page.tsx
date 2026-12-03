"use client";

import React, { useState } from "react";
import { Lock, Save } from "lucide-react";
import { usePortal } from "../../_components/PortalContext";
import { DashboardLoadingState, PageHeader } from "../../_components/ui";

export default function NotificationsSettingsPage() {
  const { data, loading, runAction } = usePortal();
  const [prefs, setPrefs] = useState<
    | {
        domainExpiration: { email: boolean; dashboard: boolean };
        hostingRenewal: { email: boolean; dashboard: boolean };
        vpsRenewal: { email: boolean; dashboard: boolean };
        backupNotifications: { email: boolean; dashboard: boolean };
        ticketUpdates: { email: boolean; dashboard: boolean };
      }
    | null
  >(null);

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  const current = prefs ?? {
    domainExpiration: data.user.notifications.domainExpiration,
    hostingRenewal: data.user.notifications.hostingRenewal,
    vpsRenewal: data.user.notifications.vpsRenewal,
    backupNotifications: data.user.notifications.backupNotifications,
    ticketUpdates: data.user.notifications.ticketUpdates,
  };

  const rows: {
    key: string;
    label: string;
    desc: string;
    email: boolean;
    dashboard: boolean;
    locked?: boolean;
    editableKey?: keyof typeof current;
  }[] = [
    {
      key: "domainExpiration",
      label: "Domain Expiration",
      desc: "30-day, 14-day, and 3-day domain renewal reminders.",
      ...current.domainExpiration,
      editableKey: "domainExpiration",
    },
    {
      key: "hostingRenewal",
      label: "Hosting Renewal",
      desc: "Upcoming shared hosting renewal notifications.",
      ...current.hostingRenewal,
      editableKey: "hostingRenewal",
    },
    {
      key: "vpsRenewal",
      label: "VPS Renewal",
      desc: "Monthly VPS compute billing reminders.",
      ...current.vpsRenewal,
      editableKey: "vpsRenewal",
    },
    {
      key: "invoiceReminders",
      label: "Invoice Reminders",
      desc: "Required billing notices for unpaid or overdue invoices.",
      ...data.user.notifications.invoiceReminders,
      locked: true,
    },
    {
      key: "paymentConfirmation",
      label: "Payment Confirmation",
      desc: "Mandatory receipts for DZD transactions.",
      ...data.user.notifications.paymentConfirmation,
      locked: true,
    },
    {
      key: "serviceSuspension",
      label: "Service Suspension",
      desc: "Critical operational warnings before service suspension.",
      ...data.user.notifications.serviceSuspension,
      locked: true,
    },
    {
      key: "backupNotifications",
      label: "Backup Notifications",
      desc: "Daily backup completion and snapshot restore updates.",
      ...current.backupNotifications,
      editableKey: "backupNotifications",
    },
    {
      key: "ticketUpdates",
      label: "Support Ticket Updates",
      desc: "Replies from Virtanis technical support engineers.",
      ...current.ticketUpdates,
      editableKey: "ticketUpdates",
    },
    {
      key: "securityAlerts",
      label: "Security Alerts",
      desc: "Mandatory alerts for logins, password resets, and 2FA changes.",
      ...data.user.notifications.securityAlerts,
      locked: true,
    },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title="Notification Preferences"
        subtitle="Configure email and in-dashboard alerts. Critical billing and security notices cannot be disabled."
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runAction({
            action: "settings.updateNotifications",
            notifications: current,
          });
        }}
        className="rounded-lg border border-[#EAEAEA] bg-white overflow-hidden"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3 text-center">Email</th>
                <th className="px-5 py-3 text-center">In-Dashboard</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#111111]">
                        {r.label}
                      </span>
                      {r.locked && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-100 text-[10px] text-[#666666]">
                          <Lock className="w-2.5 h-2.5" /> Required
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#666666] mt-0.5">{r.desc}</p>
                  </td>
                  <td className="px-5 py-4 text-center">
                    <input
                      type="checkbox"
                      checked={r.email}
                      disabled={r.locked}
                      onChange={(e) => {
                        if (!r.editableKey) return;
                        setPrefs({
                          ...current,
                          [r.editableKey]: {
                            ...current[r.editableKey],
                            email: e.target.checked,
                          },
                        });
                      }}
                      className="w-4 h-4 accent-[#111111] cursor-pointer disabled:opacity-50"
                    />
                  </td>
                  <td className="px-5 py-4 text-center">
                    <input
                      type="checkbox"
                      checked={r.dashboard}
                      disabled={r.locked}
                      onChange={(e) => {
                        if (!r.editableKey) return;
                        setPrefs({
                          ...current,
                          [r.editableKey]: {
                            ...current[r.editableKey],
                            dashboard: e.target.checked,
                          },
                        });
                      }}
                      className="w-4 h-4 accent-[#111111] cursor-pointer disabled:opacity-50"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-4 border-t border-[#EAEAEA] bg-[#FAFAFA] flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save Preferences
          </button>
        </div>
      </form>
    </div>
  );
}
