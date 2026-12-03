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

const AdminContext = createContext<AdminContextValue | null>(null);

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
      const res = await fetch("/api/admin", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/login?next=/admin/dashboard");
        return;
      }
      if (res.status === 403) {
        setError("Forbidden: Staff/Administrator role required.");
        setLoading(false);
        return;
      }
      if (!res.ok) throw new Error("Unable to load admin data");
      const json = (await res.json()) as AdminSnapshot;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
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
        const res = await fetch("/api/admin/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          message?: string;
          error?: string;
          snapshot?: AdminSnapshot;
        };
        if (!res.ok) {
          showToast(json.error || "Operation failed", "error");
          return false;
        }
        if (json.snapshot) setData(json.snapshot);
        if (json.message) showToast(json.message, "success");
        return true;
      } catch {
        showToast("Network error", "error");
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
