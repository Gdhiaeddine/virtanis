"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
} from "lucide-react";

const BADGE_STYLES: Record<string, string> = {
  Active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Online: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Healthy: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Connected: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Configured: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Answered: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Processed: "bg-emerald-50 text-emerald-700 border-emerald-200",

  Pending: "bg-amber-50 text-amber-800 border-amber-200",
  Processing: "bg-amber-50 text-amber-800 border-amber-200",
  Queued: "bg-amber-50 text-amber-800 border-amber-200",
  Verification: "bg-amber-50 text-amber-800 border-amber-200",
  Warning: "bg-amber-50 text-amber-800 border-amber-200",
  Expiring: "bg-amber-50 text-amber-800 border-amber-200",
  "Expiring Soon": "bg-amber-50 text-amber-800 border-amber-200",
  Unpaid: "bg-amber-50 text-amber-800 border-amber-200",
  Maintenance: "bg-amber-50 text-amber-800 border-amber-200",
  Retrying: "bg-amber-50 text-amber-800 border-amber-200",
  Open: "bg-zinc-900 text-white border-zinc-900",

  Failed: "bg-red-50 text-[#dc2626] border-red-200",
  Suspended: "bg-red-50 text-[#dc2626] border-red-200",
  Expired: "bg-red-50 text-[#dc2626] border-red-200",
  Overdue: "bg-red-50 text-[#dc2626] border-red-200",
  Offline: "bg-red-50 text-[#dc2626] border-red-200",
  Rejected: "bg-red-50 text-[#dc2626] border-red-200",
  Denied: "bg-red-50 text-[#dc2626] border-red-200",

  Closed: "bg-zinc-100 text-zinc-600 border-zinc-200",
  Cancelled: "bg-zinc-100 text-zinc-600 border-zinc-200",
  Inactive: "bg-zinc-100 text-zinc-600 border-zinc-200",
  Archived: "bg-zinc-200 text-zinc-700 border-zinc-300",
  Unverified: "bg-zinc-100 text-zinc-600 border-zinc-200",
};

export function AdminBadge({ status }: { status: string }) {
  const cls = BADGE_STYLES[status] ?? "bg-zinc-100 text-zinc-700 border-zinc-200";
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap ${cls}`}
    >
      {status}
    </span>
  );
}

export function AdminStatCard({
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
    <div className="rounded-lg border border-[#EAEAEA] bg-white p-4 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-[#666666] uppercase tracking-wide">
          {label}
        </span>
        <Icon className="w-3.5 h-3.5 text-[#777777]" />
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span
          className="text-xl font-semibold tracking-tight text-[#111111]"
          style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
        >
          {value}
        </span>
        {secondary && (
          <span className="text-[11px] text-[#777777] truncate">{secondary}</span>
        )}
      </div>
    </div>
  );
}

export function AdminPageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-[#EAEAEA] mb-5">
      <div>
        <h1
          className="text-xl sm:text-2xl font-semibold tracking-tight text-[#111111]"
          style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
        >
          {title}
        </h1>
        {subtitle && <p className="text-xs sm:text-sm text-[#666666] mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}

export function AdminConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  destructive = false,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-xl border border-[#EAEAEA] bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${destructive ? "bg-red-50 text-[#dc2626] border border-red-200" : "bg-zinc-100 text-[#111111]"}`}>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#111111]">{title}</h3>
            <p className="text-xs text-[#666666] leading-relaxed">{description}</p>
          </div>
        </div>
        {children && (
          <div className="mt-4 mb-4">
            {children}
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="h-8 px-3.5 rounded-md border border-[#EAEAEA] text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`h-8 px-3.5 rounded-md text-xs font-medium text-white cursor-pointer ${destructive ? "bg-[#dc2626] hover:bg-[#b91c1c]" : "bg-[#111111] hover:bg-zinc-800"}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface AdminColumn<T> {
  key: string;
  header: string;
  sortValue?: (row: T) => string | number;
  csvValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  className?: string;
}

export function AdminDataTable<T>({
  rows,
  columns,
  rowKey,
  searchPlaceholder = "Search...",
  searchFilter,
  filterOptions,
  filterFn,
  exportFileName,
  pageSize = 10,
  emptyMessage = "No records found.",
}: {
  rows: T[];
  columns: AdminColumn<T>[];
  rowKey: (row: T) => string;
  searchPlaceholder?: string;
  searchFilter?: (row: T, q: string) => boolean;
  filterOptions?: string[];
  filterFn?: (row: T, val: string) => boolean;
  exportFileName?: string;
  pageSize?: number;
  emptyMessage?: string;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [selected, setSelected] = useState<Set<string>>(new Set());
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
        const gv = col.sortValue;
        list = [...list].sort((a, b) => {
          const av = gv(a);
          const bv = gv(b);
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

  const exportCsv = () => {
    const headers = columns.filter((c) => c.key !== "actions").map((c) => c.header);
    const lines = filtered.map((r) =>
      columns
        .filter((c) => c.key !== "actions")
        .map((c) => {
          const v = c.csvValue ? c.csvValue(r) : c.sortValue ? c.sortValue(r) : "";
          return `"${String(v).replace(/"/g, '""')}"`;
        })
        .join(",")
    );
    const blob = new Blob([[headers.join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${exportFileName ?? "virtanis-export"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-hidden">
      <div className="p-3.5 border-b border-[#EAEAEA] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap flex-1">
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
                className="w-full h-8 pl-8 pr-3 rounded-md border border-[#EAEAEA] bg-[#FAFAFA] text-xs focus:outline-none focus:border-[#111111] focus:bg-white"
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
              className="h-8 px-2.5 rounded-md border border-[#EAEAEA] bg-white text-xs text-[#111111]"
            >
              <option value="All">All</option>
              {filterOptions.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          )}
          {selected.size > 0 && (
            <span className="text-[11px] font-medium text-[#111111] px-2 py-1 rounded bg-zinc-100">
              {selected.size} selected
            </span>
          )}
        </div>
        {exportFileName && (
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-[#EAEAEA] bg-white text-xs font-medium text-[#111111] hover:bg-[#FAFAFA] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#EAEAEA] bg-[#FAFAFA]">
              <th className="w-9 px-3 py-2.5">
                <input
                  type="checkbox"
                  aria-label="Select all"
                  checked={paged.length > 0 && paged.every((r) => selected.has(rowKey(r)))}
                  onChange={(e) => {
                    const next = new Set(selected);
                    if (e.target.checked) paged.forEach((r) => next.add(rowKey(r)));
                    else paged.forEach((r) => next.delete(rowKey(r)));
                    setSelected(next);
                  }}
                  className="accent-[#111111]"
                />
              </th>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-3.5 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#666666] whitespace-nowrap ${col.className ?? ""}`}
                >
                  {col.sortValue ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (sortKey === col.key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
                        else {
                          setSortKey(col.key);
                          setSortDir("asc");
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-[#111111] cursor-pointer"
                    >
                      {col.header}
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAEAEA] text-xs">
            {paged.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 1} className="px-4 py-8 text-center text-[#666666]">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              paged.map((row) => {
                const k = rowKey(row);
                return (
                  <tr key={k} className="hover:bg-[#FAFAFA]">
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={selected.has(k)}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.target.checked) next.add(k);
                          else next.delete(k);
                          setSelected(next);
                        }}
                        className="accent-[#111111]"
                      />
                    </td>
                    {columns.map((col) => (
                      <td key={col.key} className={`px-3.5 py-2.5 text-[#111111] ${col.className ?? ""}`}>
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > pageSize && (
        <div className="px-4 py-2.5 border-t border-[#EAEAEA] flex items-center justify-between text-xs text-[#666666]">
          <span>
            {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="w-7 h-7 rounded border border-[#EAEAEA] flex items-center justify-center disabled:opacity-40 cursor-pointer"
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
              className="w-7 h-7 rounded border border-[#EAEAEA] flex items-center justify-center disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminLoadingState() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-12 rounded-lg bg-zinc-200/70 w-1/3" />
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="h-24 rounded-lg bg-zinc-200/60" />
        ))}
      </div>
      <div className="h-72 rounded-lg bg-zinc-200/60" />
    </div>
  );
}
