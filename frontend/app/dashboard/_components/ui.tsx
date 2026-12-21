"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";

const STATUS_STYLES: Record<string, string> = {
  Active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Running: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Succeeded: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Available: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Answered: "bg-emerald-50 text-emerald-700 border-emerald-200",

  Pending: "bg-amber-50 text-amber-800 border-amber-200",
  "Pending Payment": "bg-amber-50 text-amber-800 border-amber-200",
  "Payment Review": "bg-amber-50 text-amber-800 border-amber-200",
  Review: "bg-amber-50 text-amber-800 border-amber-200",
  Provisioning: "bg-amber-50 text-amber-800 border-amber-200",
  Restoring: "bg-amber-50 text-amber-800 border-amber-200",
  Restarting: "bg-amber-50 text-amber-800 border-amber-200",
  Unpaid: "bg-amber-50 text-amber-800 border-amber-200",
  "Expiring Soon": "bg-amber-50 text-amber-800 border-amber-200",
  Open: "bg-zinc-900 text-white border-zinc-900",
  "Waiting for Customer": "bg-amber-50 text-amber-800 border-amber-200",

  Suspended: "bg-red-50 text-[#dc2626] border-red-200",
  Expired: "bg-red-50 text-[#dc2626] border-red-200",
  Overdue: "bg-red-50 text-[#dc2626] border-red-200",
  Failed: "bg-red-50 text-[#dc2626] border-red-200",
  Error: "bg-red-50 text-[#dc2626] border-red-200",
  Stopped: "bg-zinc-100 text-zinc-700 border-zinc-300",

  Closed: "bg-zinc-100 text-zinc-600 border-zinc-200",
  Cancelled: "bg-zinc-100 text-zinc-600 border-zinc-200",
  Refunded: "bg-zinc-100 text-zinc-600 border-zinc-200",
  Archived: "bg-zinc-100 text-zinc-600 border-zinc-200",
};

export function StatusBadge({ status }: { status: string }) {
  const cls =
    STATUS_STYLES[status] ?? "bg-zinc-100 text-zinc-700 border-zinc-200";
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${cls}`}
    >
      {status}
    </span>
  );
}

export function StatCard({
  label,
  value,
  secondary,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  secondary?: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[#666666]">{label}</span>
        <div className="w-7 h-7 rounded-md bg-[#FAFAFA] border border-[#EAEAEA] flex items-center justify-center text-[#111111]">
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span
          className="text-2xl font-semibold tracking-tight text-[#111111]"
          style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
        >
          {value}
        </span>
        {secondary && (
          <span className="text-xs text-[#777777] truncate">{secondary}</span>
        )}
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  showDemoBadge,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  showDemoBadge?: boolean;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[#EAEAEA] mb-6">
      <div className="space-y-1">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1
            className="text-2xl font-semibold tracking-tight text-[#111111]"
            style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
          >
            {title}
          </h1>
          {showDemoBadge && (
            <span className="inline-flex items-center px-2 py-0.5 rounded border border-[#EAEAEA] bg-white text-[11px] font-medium text-[#666666]">
              Demo Data
            </span>
          )}
        </div>
        {subtitle && (
          <p className="text-sm text-[#666666]">{subtitle}</p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2.5 flex-wrap">{actions}</div>
      )}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  destructive = false,
  busy = false,
  children,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  children?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-xl border border-[#EAEAEA] bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              destructive
                ? "bg-red-50 text-[#dc2626] border border-red-200"
                : "bg-zinc-100 text-[#111111] border border-[#EAEAEA]"
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="space-y-1.5">
            <h3
              className="text-base font-semibold text-[#111111]"
              style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
            >
              {title}
            </h3>
            <p className="text-sm text-[#666666] leading-relaxed">
              {description}
            </p>
            {children && <div className="mt-2 space-y-2">{children}</div>}
          </div>
        </div>
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="h-9 px-4 rounded-lg border border-[#EAEAEA] bg-white text-sm font-medium text-[#111111] hover:bg-[#FAFAFA] cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`h-9 px-4 rounded-lg text-sm font-medium text-white cursor-pointer disabled:opacity-50 ${
              destructive
                ? "bg-[#dc2626] hover:bg-[#b91c1c]"
                : "bg-[#111111] hover:bg-zinc-800"
            }`}
          >
            {busy ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface ColumnDef<T> {
  key: string;
  header: string;
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  className?: string;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  searchPlaceholder = "Search...",
  searchFilter,
  filterOptions,
  filterFn,
  emptyMessage = "No records found.",
  pageSize = 8,
  toolbarRight,
}: {
  rows: T[];
  columns: ColumnDef<T>[];
  rowKey: (row: T) => string;
  searchPlaceholder?: string;
  searchFilter?: (row: T, query: string) => boolean;
  filterOptions?: string[];
  filterFn?: (row: T, filterValue: string) => boolean;
  emptyMessage?: string;
  pageSize?: number;
  toolbarRight?: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    let list = rows;
    if (query.trim() && searchFilter) {
      const q = query.trim().toLowerCase();
      list = list.filter((r) => searchFilter(r, q));
    }
    if (filter !== "All" && filterFn) {
      list = list.filter((r) => filterFn(r, filter));
    }
    if (sortKey) {
      const col = columns.find((c) => c.key === sortKey);
      if (col?.sortValue) {
        const getVal = col.sortValue;
        list = [...list].sort((a, b) => {
          const av = getVal(a);
          const bv = getVal(b);
          if (av < bv) return sortDir === "asc" ? -1 : 1;
          if (av > bv) return sortDir === "asc" ? 1 : -1;
          return 0;
        });
      }
    }
    return list;
  }, [rows, query, searchFilter, filter, filterFn, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  return (
    <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-hidden">
      {(searchFilter || filterOptions || toolbarRight) && (
        <div className="p-4 border-b border-[#EAEAEA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap flex-1">
            {searchFilter && (
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={searchPlaceholder}
                  className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] text-sm text-[#111111] placeholder:text-[#888888] focus:outline-none focus:border-[#111111] focus:bg-white"
                />
              </div>
            )}
            {filterOptions && filterOptions.length > 0 && (
              <select
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 rounded-lg border border-[#EAEAEA] bg-white text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
              >
                <option value="All">All statuses</option>
                {filterOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            )}
          </div>
          {toolbarRight && (
            <div className="flex items-center gap-2">{toolbarRight}</div>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#EAEAEA] bg-[#FAFAFA]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#666666] whitespace-nowrap ${
                    col.className ?? ""
                  }`}
                >
                  {col.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className="inline-flex items-center gap-1 hover:text-[#111111] cursor-pointer"
                    >
                      <span>{col.header}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA]">
            {paged.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-10 text-center text-sm text-[#666666]"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              paged.map((row) => (
                <tr
                  key={rowKey(row)}
                  className="hover:bg-[#FAFAFA] transition-colors"
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-3.5 text-sm text-[#111111] ${
                        col.className ?? ""
                      }`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > pageSize && (
        <div className="px-4 py-3 border-t border-[#EAEAEA] flex items-center justify-between text-xs text-[#666666] bg-white">
          <span>
            Showing {(safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, filtered.length)} of {filtered.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="w-7 h-7 rounded border border-[#EAEAEA] flex items-center justify-center hover:bg-[#FAFAFA] disabled:opacity-40 cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-medium text-[#111111]">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="w-7 h-7 rounded border border-[#EAEAEA] flex items-center justify-center hover:bg-[#FAFAFA] disabled:opacity-40 cursor-pointer"
              aria-label="Next page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function DashboardLoadingState() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-14 rounded-lg bg-zinc-200/70 w-1/3" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-lg bg-zinc-200/60" />
        ))}
      </div>
      <div className="h-64 rounded-lg bg-zinc-200/60" />
    </div>
  );
}
