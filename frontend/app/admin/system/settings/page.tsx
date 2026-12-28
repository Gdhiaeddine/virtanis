"use client";

import React, { useState } from "react";
import { Save } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminSystemSettingsPage() {
  const { data, loading, runAction } = useAdmin();
  const [tab, setTab] = useState<"general" | "localization" | "billing" | "security" | "maintenance">("general");
  const [draft, setDraft] = useState<Partial<NonNullable<typeof data>["settings"]>>({});

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const s = { ...data.settings, ...draft };

  return (
    <div className="space-y-5 max-w-3xl">
      <AdminPageHeader title="System Settings" subtitle="Configure platform identity, DZD billing rules, localization, security, and maintenance mode." />

      <div className="flex gap-1 border-b border-[#EAEAEA] overflow-x-auto">
        {(["general", "localization", "billing", "security", "maintenance"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-xs font-medium border-b-2 capitalize cursor-pointer ${
              tab === t ? "border-[#111111] text-[#111111]" : "border-transparent text-[#666666]"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runAction({
            action: "settings.save",
            companyName: s.companyName,
            websiteUrl: s.websiteUrl,
            supportEmail: s.supportEmail,
            businessAddress: s.businessAddress,
            defaultLanguage: s.defaultLanguage,
            currency: s.currency,
            dateFormat: s.dateFormat,
            timeZone: s.timeZone,
            invoicePrefix: s.invoicePrefix,
            gracePeriodDays: Number(s.gracePeriodDays),
            requireAdminMfa: Boolean(s.requireAdminMfa),
            sessionTimeoutHours: Number(s.sessionTimeoutHours),
            maintenanceMode: Boolean(s.maintenanceMode),
            maintenanceMessage: s.maintenanceMessage,
            backupSchedule: s.backupSchedule,
            backupRetentionDays: Number(s.backupRetentionDays),
          });
        }}
        className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-4 text-xs"
      >
        {tab === "general" && (
          <div className="space-y-3">
            <div>
              <label className="block font-medium text-[#666666] mb-1">Company Name</label>
              <input value={s.companyName} onChange={(e) => setDraft((d) => ({ ...d, companyName: e.target.value }))} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
            </div>
            <div>
              <label className="block font-medium text-[#666666] mb-1">Support Email</label>
              <input value={s.supportEmail} onChange={(e) => setDraft((d) => ({ ...d, supportEmail: e.target.value }))} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
            </div>
            <div>
              <label className="block font-medium text-[#666666] mb-1">Website URL</label>
              <input value={s.websiteUrl} onChange={(e) => setDraft((d) => ({ ...d, websiteUrl: e.target.value }))} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
            </div>
            <div>
              <label className="block font-medium text-[#666666] mb-1">Business Address</label>
              <input value={s.businessAddress} onChange={(e) => setDraft((d) => ({ ...d, businessAddress: e.target.value }))} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
            </div>
          </div>
        )}

        {tab === "localization" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#666666] mb-1">Default Language</label>
              <select value={s.defaultLanguage} onChange={(e) => setDraft((d) => ({ ...d, defaultLanguage: e.target.value as "EN" | "FR" }))} className="w-full h-9 px-3 rounded border border-[#EAEAEA] bg-white">
                <option value="EN">EN</option>
                <option value="FR">FR</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#666666] mb-1">Time Zone</label>
              <input value={s.timeZone} onChange={(e) => setDraft((d) => ({ ...d, timeZone: e.target.value }))} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
            </div>
            <div>
              <label className="block font-medium text-[#666666] mb-1">Date Format</label>
              <input value={s.dateFormat} onChange={(e) => setDraft((d) => ({ ...d, dateFormat: e.target.value }))} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
            </div>
            <div>
              <label className="block font-medium text-[#666666] mb-1">Currency</label>
              <input value={s.currency} disabled className="w-full h-9 px-3 rounded border border-[#EAEAEA] bg-[#FAFAFA]" />
            </div>
          </div>
        )}

        {tab === "billing" && (
          <div className="space-y-3">
            <div>
              <label className="block font-medium text-[#666666] mb-1">Invoice Prefix</label>
              <input value={s.invoicePrefix} onChange={(e) => setDraft((d) => ({ ...d, invoicePrefix: e.target.value }))} className="w-48 h-9 px-3 rounded border border-[#EAEAEA] font-mono" />
            </div>
            <div>
              <label className="block font-medium text-[#666666] mb-1">Grace Period (Days before suspension)</label>
              <input type="number" min={1} max={30} value={s.gracePeriodDays} onChange={(e) => setDraft((d) => ({ ...d, gracePeriodDays: Number(e.target.value) }))} className="w-32 h-9 px-3 rounded border border-[#EAEAEA]" />
            </div>
          </div>
        )}

        {tab === "security" && (
          <div className="space-y-3">
            <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
              <input type="checkbox" checked={s.requireAdminMfa} onChange={(e) => setDraft((d) => ({ ...d, requireAdminMfa: e.target.checked }))} />
              Require Admin MFA for sensitive actions
            </label>
            <div>
              <label className="block font-medium text-[#666666] mb-1">Session Expiration (Hours)</label>
              <input type="number" min={1} max={168} value={s.sessionTimeoutHours} onChange={(e) => setDraft((d) => ({ ...d, sessionTimeoutHours: Number(e.target.value) }))} className="w-32 h-9 px-3 rounded border border-[#EAEAEA]" />
            </div>
          </div>
        )}

        {tab === "maintenance" && (
          <div className="space-y-3">
            <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
              <input type="checkbox" checked={s.maintenanceMode} onChange={(e) => setDraft((d) => ({ ...d, maintenanceMode: e.target.checked }))} className="accent-[#dc2626]" />
              Enable Platform Maintenance Mode
            </label>
            <div>
              <label className="block font-medium text-[#666666] mb-1">Maintenance Message</label>
              <input value={s.maintenanceMessage} onChange={(e) => setDraft((d) => ({ ...d, maintenanceMessage: e.target.value }))} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
            </div>
          </div>
        )}

        <button type="submit" className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-[#111111] text-white font-medium cursor-pointer">
          <Save className="w-3.5 h-3.5" /> Save Settings
        </button>
      </form>
    </div>
  );
}
