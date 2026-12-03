"use client";

import React, { useState } from "react";
import { KeyRound, Laptop, ShieldCheck } from "lucide-react";
import { usePortal } from "../../_components/PortalContext";
import {
  ConfirmDialog,
  DashboardLoadingState,
  PageHeader,
} from "../../_components/ui";

export default function SecuritySettingsPage() {
  const { data, loading, runAction } = usePortal();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmDisable2fa, setConfirmDisable2fa] = useState(false);

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title="Security Settings"
        subtitle="Manage your password, two-factor authentication, active sessions, and security log."
      />

      {/* Password */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await runAction({
            action: "settings.changePassword",
            currentPassword,
            newPassword,
          });
          if (ok) {
            setCurrentPassword("");
            setNewPassword("");
          }
        }}
        className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-4"
      >
        <h2 className="text-sm font-semibold text-[#111111] flex items-center gap-2">
          <KeyRound className="w-4 h-4" /> Change Password
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#666666] mb-1">
              Current Password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#666666] mb-1">
              New Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm"
            />
          </div>
        </div>
        <button
          type="submit"
          className="h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
        >
          Update Password
        </button>
      </form>

      {/* Two-Factor Authentication */}
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-[#111111] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" /> Two-Factor Authentication (2FA)
          </h2>
          <p className="text-xs text-[#666666]">
            {data.user.twoFactorEnabled
              ? "Authenticator app (TOTP) is currently protecting your account."
              : "Add an extra verification step using Google Authenticator or Authy."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (data.user.twoFactorEnabled) {
              setConfirmDisable2fa(true);
            } else {
              void runAction({ action: "settings.toggle2fa", enabled: true });
            }
          }}
          className={`h-9 px-4 rounded-lg text-xs font-medium cursor-pointer shrink-0 ${
            data.user.twoFactorEnabled
              ? "border border-[#EAEAEA] bg-white text-[#dc2626] hover:bg-red-50"
              : "bg-[#111111] text-white hover:bg-zinc-800"
          }`}
        >
          {data.user.twoFactorEnabled ? "Disable 2FA" : "Enable 2FA"}
        </button>
      </div>

      {/* Active Sessions */}
      <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EAEAEA]">
          <h2 className="text-sm font-semibold text-[#111111] flex items-center gap-2">
            <Laptop className="w-4 h-4" /> Active Sessions
          </h2>
        </div>
        <div className="divide-y divide-[#EAEAEA]">
          {data.sessions.map((s) => (
            <div
              key={s.id}
              className="px-5 py-3.5 flex items-center justify-between gap-3 text-sm"
            >
              <div>
                <p className="font-medium text-[#111111]">
                  {s.device} — {s.browser}{" "}
                  {s.current && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px]">
                      Current
                    </span>
                  )}
                </p>
                <p className="text-xs text-[#666666]">
                  IP: <span className="font-mono">{s.ipAddress}</span> •{" "}
                  {s.lastActivity}
                </p>
              </div>
              {!s.current && (
                <button
                  type="button"
                  onClick={() =>
                    runAction({
                      action: "settings.revokeSession",
                      sessionId: s.id,
                    })
                  }
                  className="h-8 px-3 rounded-md border border-[#EAEAEA] text-xs font-medium text-[#dc2626] hover:bg-red-50 cursor-pointer"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Security Activity */}
      <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EAEAEA]">
          <h2 className="text-sm font-semibold text-[#111111]">
            Security Activity
          </h2>
        </div>
        <div className="divide-y divide-[#EAEAEA] text-sm">
          {data.securityEvents.map((ev) => (
            <div
              key={ev.id}
              className="px-5 py-3 flex items-center justify-between gap-3"
            >
              <div>
                <p className="font-medium text-[#111111]">{ev.event}</p>
                <p className="text-xs text-[#666666]">
                  {ev.ipAddress} • {ev.location}
                </p>
              </div>
              <span className="text-xs text-[#888888]">
                {ev.createdAt.slice(0, 16).replace("T", " ")}
              </span>
            </div>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={confirmDisable2fa}
        title="Disable Two-Factor Authentication?"
        description="Disabling 2FA reduces account protection for your domains, VPS servers, and billing."
        confirmLabel="Disable 2FA"
        destructive
        onCancel={() => setConfirmDisable2fa(false)}
        onConfirm={async () => {
          setConfirmDisable2fa(false);
          await runAction({ action: "settings.toggle2fa", enabled: false });
        }}
      />
    </div>
  );
}
