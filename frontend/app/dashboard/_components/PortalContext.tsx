"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import type { PortalSnapshot } from "@/lib/portal-types";

interface ToastItem {
  id: string;
  type: "success" | "error";
  message: string;
}

interface PortalContextValue {
  data: PortalSnapshot | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  runAction: (payload: Record<string, unknown>) => Promise<boolean>;
  showToast: (message: string, type?: "success" | "error") => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [data, setData] = useState<PortalSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch("/api/portal", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/login?next=/dashboard");
        return;
      }
      if (!res.ok) {
        throw new Error("Unable to load dashboard data");
      }
      const json = (await res.json()) as PortalSnapshot;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data");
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
        const res = await fetch("/api/portal/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          message?: string;
          error?: string;
          snapshot?: PortalSnapshot;
        };
        if (!res.ok) {
          showToast(json.error || "Operation failed", "error");
          return false;
        }
        if (json.snapshot) {
          setData(json.snapshot);
        }
        if (json.message) {
          showToast(json.message, "success");
        }
        return true;
      } catch {
        showToast("Network error. Please try again.", "error");
        return false;
      }
    },
    [showToast]
  );

  return (
    <PortalContext.Provider
      value={{ data, loading, error, refresh, runAction, showToast }}
    >
      {children}
      {/* Discreet Toast Notifications */}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-start gap-2.5 rounded-lg border border-[#EAEAEA] bg-white px-4 py-3 text-sm text-[#111111] shadow-lg"
          >
            {toast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[#dc2626] shrink-0 mt-0.5" />
            )}
            <span className="flex-1 text-[13px] font-medium leading-snug">
              {toast.message}
            </span>
            <button
              type="button"
              onClick={() =>
                setToasts((prev) => prev.filter((t) => t.id !== toast.id))
              }
              className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </PortalContext.Provider>
  );
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    throw new Error("usePortal must be used inside PortalProvider");
  }
  return ctx;
}
