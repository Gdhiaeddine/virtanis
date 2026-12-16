"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, Laptop, ShieldCheck } from "lucide-react";
import QRCode from "qrcode";
import { api } from "@/lib/api-client";
import { usePortal } from "../../_components/PortalContext";
import {
  ConfirmDialog,
  DashboardLoadingState,
  PageHeader,
} from "../../_components/ui";

export default function SecuritySettingsPage() {
  const { data, loading, runAction, showToast } = usePortal();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmDisable2fa, setConfirmDisable2fa] = useState(false);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [twoFactorSetup, setTwoFactorSetup] = useState<{
    secret: string;
    otpauthUrl: string;
  } | null>(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [settingUp2fa, setSettingUp2fa] = useState(false);

  useEffect(() => {
    let active = true;
    if (!twoFactorSetup?.otpauthUrl) {
      setQrCodeDataUrl("");
      return;
    }
    QRCode.toDataURL(twoFactorSetup.otpauthUrl, {
      width: 180,
      margin: 2,
      color: { dark: "#111111", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setQrCodeDataUrl(url);
      })
      .catch(() => {
        if (active) setQrCodeDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [twoFactorSetup]);

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-6">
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
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
            disabled={settingUp2fa}
            onClick={async () => {
              if (data.user.twoFactorEnabled) {
                setConfirmDisable2fa(true);
              } else if (twoFactorSetup) {
                setTwoFactorSetup(null);
                setTwoFactorCode("");
              } else {
                setSettingUp2fa(true);
                try {
                  const res = (await api.portal.action({
                    action: "settings.setup2fa",
                  })) as Record<string, unknown>;
                  const setup = res.twoFactorSetup as
                    | { secret: string; otpauthUrl: string }
                    | undefined;
                  if (setup) {
                    setTwoFactorSetup(setup);
                    setTwoFactorCode("");
                  }
                } catch (err) {
                  showToast(
                    err instanceof Error ? err.message : "Failed to initialize 2FA setup",
                    "error",
                  );
                } finally {
                  setSettingUp2fa(false);
                }
              }
            }}
            className={`h-9 px-4 rounded-lg text-xs font-medium cursor-pointer shrink-0 ${
              data.user.twoFactorEnabled
                ? "border border-[#EAEAEA] bg-white text-[#dc2626] hover:bg-red-50"
                : "bg-[#111111] text-white hover:bg-zinc-800"
            }`}
          >
            {data.user.twoFactorEnabled
              ? "Disable 2FA"
              : twoFactorSetup
                ? "Cancel Setup"
                : settingUp2fa
                  ? "Generating..."
                  : "Enable 2FA"}
          </button>
        </div>

        {!data.user.twoFactorEnabled && twoFactorSetup && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await runAction({
                action: "settings.toggle2fa",
                enabled: true,
                code: twoFactorCode,
              });
              if (ok) {
                setTwoFactorSetup(null);
                setTwoFactorCode("");
              }
            }}
            className="pt-4 border-t border-[#EAEAEA] space-y-3"
          >
            <p className="text-xs text-[#666666]">
              Scan this QR code with Google Authenticator, Authy, or 1Password (or enter the setup key manually), then enter the 6-digit code below to activate 2FA:
            </p>
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
              {qrCodeDataUrl && (
                <div className="rounded-lg border border-[#EAEAEA] bg-white p-2 shrink-0">
                  <img
                    src={qrCodeDataUrl}
                    alt="Two-Factor Authentication QR Code"
                    width={160}
                    height={160}
                    className="block"
                  />
                </div>
              )}
              <div className="rounded-md bg-zinc-50 border border-[#EAEAEA] p-3 space-y-1 flex-1 w-full">
                <p className="text-[11px] font-medium text-[#666666]">Manual Setup Key (Base32)</p>
                <p className="font-mono text-xs text-[#111111] break-all select-all">
                  {twoFactorSetup.secret}
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={twoFactorCode}
                onChange={(e) =>
                  setTwoFactorCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="Enter 6-digit code"
                className="h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm font-mono w-full sm:w-48"
              />
              <button
                type="submit"
                disabled={twoFactorCode.length !== 6}
                className="h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
              >
                Verify &amp; Activate 2FA
              </button>
            </div>
          </form>
        )}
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
                  onClick={() => setConfirmRevokeId(s.id)}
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

      <ConfirmDialog
        open={Boolean(confirmRevokeId)}
        title="Revoke This Session?"
        description="The selected device will be signed out immediately and must authenticate again to access your account."
        confirmLabel="Revoke Session"
        destructive
        onCancel={() => setConfirmRevokeId(null)}
        onConfirm={async () => {
          const id = confirmRevokeId;
          setConfirmRevokeId(null);
          if (!id) return;
          await runAction({ action: "settings.revokeSession", sessionId: id });
        }}
      />
    </div>
  );
}
