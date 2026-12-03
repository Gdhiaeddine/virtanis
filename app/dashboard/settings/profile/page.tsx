"use client";

import React, { useState } from "react";
import { Mail, Save } from "lucide-react";
import { usePortal } from "../../_components/PortalContext";
import { DashboardLoadingState, PageHeader } from "../../_components/ui";

export default function ProfileSettingsPage() {
  const { data, loading, runAction } = usePortal();
  const [form, setForm] = useState<{
    fullName: string;
    phone: string;
    companyName: string;
    address: string;
    country: string;
    city: string;
    postalCode: string;
    nifOrTaxId: string;
  } | null>(null);
  const [newEmail, setNewEmail] = useState("");

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  const current = form ?? {
    fullName: data.user.fullName,
    phone: data.user.phone,
    companyName: data.user.companyName,
    address: data.user.address,
    country: data.user.country,
    city: data.user.city,
    postalCode: data.user.postalCode,
    nifOrTaxId: data.user.nifOrTaxId,
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        title="Profile Settings"
        subtitle="Manage your personal details, company billing address, and tax information."
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runAction({
            action: "settings.updateProfile",
            ...current,
          });
        }}
        className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {(
            [
              ["fullName", "Full Name"],
              ["phone", "Phone Number"],
              ["companyName", "Company Name"],
              ["nifOrTaxId", "NIF / Tax ID (Billing)"],
              ["address", "Street Address"],
              ["city", "City / Wilaya"],
              ["postalCode", "Postal Code"],
              ["country", "Country"],
            ] as const
          ).map(([field, label]) => (
            <div key={field}>
              <label className="block text-xs font-medium text-[#666666] mb-1">
                {label}
              </label>
              <input
                type="text"
                value={current[field]}
                onChange={(e) =>
                  setForm({ ...current, [field]: e.target.value })
                }
                className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm"
              />
            </div>
          ))}
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" /> Save Changes
        </button>
      </form>

      {/* Change Email (Requires Verification) */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await runAction({
            action: "settings.requestEmailChange",
            newEmail,
          });
          if (ok) setNewEmail("");
        }}
        className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-4"
      >
        <div>
          <h2 className="text-sm font-semibold text-[#111111] flex items-center gap-2">
            <Mail className="w-4 h-4" /> Account Email Address
          </h2>
          <p className="text-xs text-[#666666] mt-1">
            Current email: <strong className="text-[#111111]">{data.user.email}</strong>. Changing your account email requires clicking a verification link sent to the new address.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="email"
            required
            placeholder="new-email@company.dz"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            className="flex-1 h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm"
          />
          <button
            type="submit"
            className="h-9 px-4 rounded-lg border border-[#EAEAEA] bg-white text-xs font-medium text-[#111111] hover:bg-[#FAFAFA] cursor-pointer"
          >
            Change Email
          </button>
        </div>
      </form>
    </div>
  );
}
