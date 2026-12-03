"use client";

import React, { useState } from "react";
import { Save } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminSystemSettingsPage() {
  const { data, loading, runAction } = useAdmin();
  const [tab, setTab] = useState<"general" | "localization" | "billing" | "security" | "maintenance">("general");
  const [companyName, setCompanyName] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [gracePeriodDays, setGracePeriodDays] = useState(7);
  const [maintenanceMode, setMaintenanceMode] = useState(false);

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const currentCompany = companyName || data.settings.companyName;
  const currentSupport = supportEmail || data.settings.supportEmail;

  return (
    <div className="space-y-5 max-w-3xl">
      <AdminPageHeader title="System Settings" subtitle="Configure platform identity, DZD billing rules, localization, and maintenance mode." />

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
            companyName: currentCompany,
            supportEmail: currentSupport,
            gracePeriodDays,
            maintenanceMode,
          });
        }}
        className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-4 text-xs"
      >
        {tab === "general" && (
          <div className="space-y-3">
            <div>
              <label className="block font-medium text-[#666666] mb-1">Company Name</label>
              <input value={currentCompany} onChange={(e) => setCompanyName(e.target.value)} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
            </div>
            <div>
              <label className="block font-medium text-[#666666] mb-1">Support Email</label>
              <input value={currentSupport} onChange={(e) => setSupportEmail(e.target.value)} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
            </div>
            <p className="text-[#777777]">Website URL: {data.settings.websiteUrl} • Address: {data.settings.businessAddress}</p>
          </div>
        )}

        {tab === "localization" && (
          <div className="space-y-2">
            <p><strong>Currency:</strong> {data.settings.currency}</p>
            <p><strong>Time Zone:</strong> {data.settings.timeZone}</p>
            <p><strong>Default Language:</strong> {data.settings.defaultLanguage}</p>
            <p><strong>Date Format:</strong> {data.settings.dateFormat}</p>
          </div>
        )}

        {tab === "billing" && (
          <div className="space-y-3">
            <p><strong>Invoice Prefix:</strong> <span className="font-mono">{data.settings.invoicePrefix}</span></p>
            <div>
              <label className="block font-medium text-[#666666] mb-1">Grace Period (Days before suspension)</label>
              <input type="number" min={1} max={30} value={gracePeriodDays} onChange={(e) => setGracePeriodDays(Number(e.target.value))} className="w-32 h-9 px-3 rounded border border-[#EAEAEA]" />
            </div>
          </div>
        )}

        {tab === "security" && (
          <div className="space-y-2">
            <p><strong>Admin MFA Requirement:</strong> {data.settings.requireAdminMfa ? "Required for all staff" : "Optional"}</p>
            <p><strong>Session Expiration:</strong> {data.settings.sessionTimeoutHours} hours</p>
          </div>
        )}

        {tab === "maintenance" && (
          <div className="space-y-3">
            <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
              <input type="checkbox" checked={maintenanceMode} onChange={(e) => setMaintenanceMode(e.target.checked)} className="accent-[#dc2626]" />
              Enable Platform Maintenance Mode
            </label>
            <p className="text-[#666666]">Message: {data.settings.maintenanceMessage}</p>
          </div>
        )}

        <button type="submit" className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-[#111111] text-white font-medium cursor-pointer">
          <Save className="w-3.5 h-3.5" /> Save Settings
        </button>
      </form>
    </div>
  );
}
