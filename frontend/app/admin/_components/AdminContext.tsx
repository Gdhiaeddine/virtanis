"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, ShieldCheck, X } from "lucide-react";
import type { AdminSnapshot } from "@/lib/admin-types";
import {
  api,
  ApiError,
  type AdminSnapshotResponse,
  type AdminActionResponse,
} from "@/lib/api-client";

interface ToastItem {
  id: string;
  type: "success" | "error";
  message: string;
}

interface MfaPromptState {
  payload: Record<string, unknown>;
  error: string | null;
  resolve: (value: boolean) => void;
}

interface AdminContextValue {
  data: AdminSnapshot | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  runAction: (payload: Record<string, unknown>) => Promise<boolean>;
  runActionWithData: (
    payload: Record<string, unknown>
  ) => Promise<{ ok: boolean; data?: unknown }>;
  showToast: (message: string, type?: "success" | "error") => void;
}

export const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [data, setData] = useState<AdminSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [mfaPrompt, setMfaPrompt] = useState<MfaPromptState | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaSubmitting, setMfaSubmitting] = useState(false);

  const showToast = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const json = await api.admin.getSnapshot();
      setData(json as AdminSnapshot);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load";
      if (
        (err instanceof ApiError && err.status === 401) ||
        message.includes("401") ||
        message.includes("Unauthorized")
      ) {
        router.replace("/login?next=/admin/dashboard");
        return;
      }
      if (
        (err instanceof ApiError && err.status === 403) ||
        message.includes("403") ||
        message.includes("Forbidden")
      ) {
        setError("Forbidden: Staff/Administrator role required.");
        setLoading(false);
        return;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const applyActionResult = useCallback(
    (json: Record<string, unknown>): string | null => {
      const errorMsg = typeof json.error === "string" ? json.error : undefined;
      if (errorMsg) return errorMsg;
      if (json.snapshot && typeof json.snapshot === "object") {
        setData(json.snapshot as AdminSnapshot);
      }
      const successMsg = typeof json.message === "string" ? json.message : undefined;
      if (successMsg) showToast(successMsg, "success");
      return null;
    },
    [showToast]
  );

  const runActionWithData = useCallback(
    async (
      payload: Record<string, unknown>
    ): Promise<{ ok: boolean; data?: unknown }> => {
      try {
        const res = await api.admin.action(payload);
        const typed = res as Record<string, unknown>;
        const errorMsg = applyActionResult(typed);
        if (errorMsg) {
          showToast(errorMsg || "Operation failed", "error");
          return { ok: false };
        }
        return { ok: true, data: typed.data };
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.code === "mfa_required" || err.code === "invalid_mfa_code") {
            const ok = await new Promise<boolean>((resolve) => {
              setMfaCode("");
              setMfaPrompt({
                payload,
                error: err.code === "invalid_mfa_code" ? err.message : null,
                resolve,
              });
            });
            return { ok };
          }
          if (err.code === "mfa_setup_required") {
            showToast(err.message, "error");
            return { ok: false };
          }
          showToast(err.message, "error");
          return { ok: false };
        }
        showToast(err instanceof Error ? err.message : "Network error", "error");
        return { ok: false };
      }
    },
    [applyActionResult, showToast]
  );

  const runAction = useCallback(
    async (payload: Record<string, unknown>): Promise<boolean> => {
      const res = await runActionWithData(payload);
      return res.ok;
    },
    [runActionWithData]
  );

  const handleMfaCancel = useCallback(() => {
    mfaPrompt?.resolve(false);
    setMfaPrompt(null);
    setMfaCode("");
    setMfaSubmitting(false);
  }, [mfaPrompt]);

  const handleMfaSubmit = useCallback(async () => {
    if (!mfaPrompt || mfaSubmitting) return;
    const code = mfaCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setMfaPrompt((prev) =>
        prev
          ? { ...prev, error: "Enter the 6-digit code from your authenticator app." }
          : prev
      );
      return;
    }
    setMfaSubmitting(true);
    try {
      const response = await api.admin.action({ ...mfaPrompt.payload, totpCode: code });
      const json = response as Record<string, unknown>;
      const errorMsg = applyActionResult(json);
      if (errorMsg) {
        showToast(errorMsg, "error");
        mfaPrompt.resolve(false);
      } else {
        mfaPrompt.resolve(true);
      }
      setMfaPrompt(null);
      setMfaCode("");
    } catch (err) {
      if (err instanceof ApiError && err.code === "invalid_mfa_code") {
        setMfaPrompt((prev) =>
          prev ? { ...prev, error: err.message } : prev
        );
        setMfaCode("");
      } else {
        showToast(err instanceof Error ? err.message : "MFA verification failed", "error");
        mfaPrompt.resolve(false);
        setMfaPrompt(null);
        setMfaCode("");
      }
    } finally {
      setMfaSubmitting(false);
    }
  }, [mfaPrompt, mfaCode, mfaSubmitting, applyActionResult, showToast]);

  return (
    <AdminContext.Provider
      value={{
        data,
        loading,
        error,
        refresh,
        runAction,
        runActionWithData,
        showToast,
      }}
    >
      {children}
      {mfaPrompt && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-mfa-title"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleMfaSubmit();
            }}
            className="w-full max-w-md rounded-xl border border-[#EAEAEA] bg-white p-6 shadow-xl"
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-zinc-100 text-[#111111] border border-[#EAEAEA]">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <h3 id="admin-mfa-title" className="text-sm font-semibold text-[#111111]">
                  Confirm with multi-factor authentication
                </h3>
                <p className="text-xs text-[#666666] leading-relaxed">
                  This is a sensitive operation. Enter the current 6-digit code from your
                  authenticator app to continue.
                </p>
              </div>
            </div>

            <label className="block mt-4 text-xs font-medium text-[#666666]" htmlFor="admin-mfa-code">
              Authentication code
            </label>
            <input
              id="admin-mfa-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              value={mfaCode}
              onChange={(e) => {
                setMfaCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                if (mfaPrompt?.error) {
                  setMfaPrompt((prev) => (prev ? { ...prev, error: null } : prev));
                }
              }}
              placeholder="000000"
              className="mt-1 w-full h-10 px-3 rounded-md border border-[#EAEAEA] font-mono tracking-[0.35em] text-center text-sm focus:outline-none focus:ring-2 focus:ring-[#111111]/15"
            />

            {mfaPrompt.error && (
              <p className="mt-2 text-xs text-[#dc2626]" role="alert">
                {mfaPrompt.error}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleMfaCancel}
                disabled={mfaSubmitting}
                className="h-8 px-3.5 rounded-md border border-[#EAEAEA] text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={mfaSubmitting}
                className="h-8 px-3.5 rounded-md bg-[#111111] text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
              >
                {mfaSubmitting ? "Verifying..." : "Verify & Continue"}
              </button>
            </div>
          </form>
        </div>
      )}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-2.5 rounded-lg border border-[#EAEAEA] bg-white px-4 py-3 text-sm text-[#111111] shadow-lg"
          >
            {t.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[#dc2626] shrink-0 mt-0.5" />
            )}
            <span className="flex-1 text-[13px] font-medium">{t.message}</span>
            <button
              type="button"
              onClick={() =>
                setToasts((prev) => prev.filter((x) => x.id !== t.id))
              }
              className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used inside AdminProvider");
  return ctx;
}
