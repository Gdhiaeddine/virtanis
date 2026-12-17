"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import QRCode from "qrcode";
import { api } from "@/lib/api-client";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminSecuritySettingsPage() {
  const { data, loading, refresh, showToast } = useAdmin();
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!setup?.otpauthUrl) {
      setQrCodeDataUrl("");
      return;
    }
    QRCode.toDataURL(setup.otpauthUrl, {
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
  }, [setup]);

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const mfaConfigured = Boolean(data.currentAdmin.mfaConfigured);

  const startSetup = async () => {
    setBusy(true);
    setSetupError(null);
    try {
      const res = await api.mfa.setup();
      setSetup(res);
      setCode("");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to start MFA setup";
      setSetupError(message);
      showToast(message, "error");
    } finally {
      setBusy(false);
    }
  };

  const verifyAndEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = code.trim();
    if (!/^\d{6}$/.test(normalized)) {
      setSetupError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    setSetupError(null);
    try {
      await api.mfa.enable(normalized);
      await refresh();
      setSetup(null);
      setCode("");
      showToast("Multi-factor authentication enabled for your staff account.", "success");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to verify MFA code";
      setSetupError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <AdminPageHeader title="Admin Security Settings" subtitle="Privileged access controls, MFA enforcement, and secret masking policies." />
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between py-2 border-b border-[#EAEAEA]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <div>
              <p className="font-semibold text-[#111111]">Staff MFA Enforcement</p>
              <p className="text-[#666666]">Required for Super Admin, Admin, Billing, and Tech Support.</p>
            </div>
          </div>
          <AdminBadge status={mfaConfigured ? "Active" : "Warning"} />
        </div>

        <div className="flex items-center justify-between py-2 border-b border-[#EAEAEA]">
          <div>
            <p className="font-semibold text-[#111111]">Provider API Secret Masking</p>
            <p className="text-[#666666]">All HestiaCP, Proxmox, Chargily, and Registrar tokens are masked in UI and server-only.</p>
          </div>
          <AdminBadge status="Active" />
        </div>
        <div className="flex items-center justify-between py-2">
          <div>
            <p className="font-semibold text-[#111111]">Backend RBAC &amp; MFA Enforcement</p>
            <p className="text-[#666666]">Every /api/admin/action mutation checks session role and sensitive operations require a fresh TOTP code.</p>
          </div>
          <AdminBadge status="Active" />
        </div>
      </div>

      <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-4 text-xs">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#111111]" />
            <div>
              <p className="font-semibold text-[#111111]">Your Authenticator App (TOTP)</p>
              <p className="text-[#666666]">
                {mfaConfigured
                  ? "Your account is protected. Sensitive admin actions ask for a fresh 6-digit code."
                  : "Set up an authenticator app to unlock sensitive admin actions such as payments, refunds, suspensions, and settings changes."}
              </p>
            </div>
          </div>
          <AdminBadge status={mfaConfigured ? "Active" : "Pending"} />
        </div>

        {!setup && (
          <button
            type="button"
            onClick={() => void startSetup()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-[#111111] text-white font-medium cursor-pointer disabled:opacity-50"
          >
            {busy ? "Preparing..." : mfaConfigured ? "Re-enroll Authenticator" : "Set Up MFA"}
          </button>
        )}

        {setup && (
          <form onSubmit={verifyAndEnable} className="space-y-4 border-t border-[#EAEAEA] pt-4">
            <div className="flex flex-col sm:flex-row gap-4">
              {qrCodeDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrCodeDataUrl}
                  alt="Authenticator QR code"
                  className="w-[180px] h-[180px] rounded border border-[#EAEAEA]"
                />
              )}
              <div className="space-y-2 flex-1">
                <p className="text-[#666666] leading-relaxed">
                  Scan this QR code with Google Authenticator, Authy, or 1Password, or enter the setup key manually, then enter the 6-digit code below to activate MFA.
                </p>
                <div>
                  <p className="text-[11px] font-medium text-[#666666]">Manual Setup Key (Base32)</p>
                  <code className="mt-1 block rounded border border-[#EAEAEA] bg-[#FAFAFA] px-2.5 py-2 font-mono text-[11px] break-all text-[#111111]">
                    {setup.secret}
                  </code>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="admin-mfa-enroll-code" className="block font-medium text-[#666666] mb-1">
                6-digit verification code
              </label>
              <input
                id="admin-mfa-enroll-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="w-40 h-9 px-3 rounded border border-[#EAEAEA] font-mono tracking-[0.25em]"
              />
            </div>

            {setupError && (
              <p className="text-[#dc2626]" role="alert">
                {setupError}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center h-9 px-4 rounded bg-[#111111] text-white font-medium cursor-pointer disabled:opacity-50"
              >
                {busy ? "Verifying..." : "Verify & Activate MFA"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSetup(null);
                  setCode("");
                  setSetupError(null);
                }}
                disabled={busy}
                className="inline-flex items-center h-9 px-4 rounded border border-[#EAEAEA] font-medium cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {!setup && setupError && (
          <p className="text-[#dc2626]" role="alert">
            {setupError}
          </p>
        )}
      </div>
    </div>
  );
}
