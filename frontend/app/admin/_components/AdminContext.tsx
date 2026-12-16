"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import type { AdminSnapshot } from "@/lib/admin-types";
import { api, type AdminSnapshotResponse, type AdminActionResponse } from "@/lib/api-client";

interface ToastItem {
  id: string;
  type: "success" | "error";
  message: string;
}

interface AdminContextValue {
  data: AdminSnapshot | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  runAction: (payload: Record<string, unknown>) => Promise<boolean>;
  showToast: (message: string, type?: "success" | "error") => void;
}

export const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [data, setData] = useState<AdminSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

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
      if (message.includes("401") || message.includes("Unauthorized")) {
        router.replace("/login?next=/admin/dashboard");
        return;
      }
      if (message.includes("403") || message.includes("Forbidden")) {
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

  const runAction = useCallback(
    async (payload: Record<string, unknown>): Promise<boolean> => {
      try {
        const data = await api.admin.action(payload);
        const json = data as Record<string, unknown>;
        const errorMsg = typeof json.error === 'string' ? json.error : undefined;
        if (errorMsg) {
          showToast(errorMsg || "Operation failed", "error");
          return false;
        }
        if (json.snapshot && typeof json.snapshot === 'object') setData(json.snapshot as AdminSnapshot);
        const successMsg = typeof json.message === 'string' ? json.message : undefined;
        if (successMsg) showToast(successMsg, "success");
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Network error", "error");
        return false;
      }
    },
    [showToast]
  );

  return (
    <AdminContext.Provider
      value={{ data, loading, error, refresh, runAction, showToast }}
    >
      {children}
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
