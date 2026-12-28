"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ExternalLink,
  KeyRound,
  Mail,
  Network,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { usePortal } from "../../_components/PortalContext";
import { apiRequest } from "@/lib/api-client";
import type { HostingPhase4Overview } from "@/lib/portal-types";
import {
  ConfirmDialog,
  DashboardLoadingState,
  PageHeader,
  StatusBadge,
} from "../../_components/ui";

type HostingTab =
  | "overview"
  | "websites"
  | "emails"
  | "databases"
  | "ftp"
  | "ssl"
  | "backups"
  | "access";

export default function HostingDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, runAction, showToast } = usePortal();
  const [tab, setTab] = useState<HostingTab>("overview");

  const [newSiteDomain, setNewSiteDomain] = useState("");
  const [newSiteKind, setNewSiteKind] = useState<"Addon" | "Subdomain">(
    "Subdomain"
  );
  const [newMailLocal, setNewMailLocal] = useState("");
  const [newDbName, setNewDbName] = useState("");
  const [newDbType, setNewDbType] = useState<
    "MySQL 8.0" | "PostgreSQL 16" | "Redis 7"
  >("MySQL 8.0");
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [confirmDeleteMailboxId, setConfirmDeleteMailboxId] = useState<
    string | null
  >(null);
  const [confirmDeleteDbId, setConfirmDeleteDbId] = useState<string | null>(
    null
  );
  const [resetPasswordEmail, setResetPasswordEmail] = useState<string | null>(
    null,
  );
  const [newMailPassword, setNewMailPassword] = useState("");
  const [editQuotaEmail, setEditQuotaEmail] = useState<string | null>(null);
  const [newQuotaMb, setNewQuotaMb] = useState(1024);
  const [confirmResetFtp, setConfirmResetFtp] = useState(false);
  const [confirmProviderRestoreId, setConfirmProviderRestoreId] = useState<
    string | null
  >(null);
  const [confirmDomainRemove, setConfirmDomainRemove] = useState<{
    domain: string;
    kind: "Addon" | "Subdomain";
  } | null>(null);
  const [editDocRootDomain, setEditDocRootDomain] = useState<string | null>(
    null,
  );
  const [newDocumentRoot, setNewDocumentRoot] = useState("");
  const [newFtpHome, setNewFtpHome] = useState("public_html");
  const [newFtpQuota, setNewFtpQuota] = useState(1024);
  const [confirmFtpRemove, setConfirmFtpRemove] = useState<string | null>(null);
  const [editFtpHomedirUser, setEditFtpHomedirUser] = useState<string | null>(
    null,
  );
  const [editFtpQuotaUser, setEditFtpQuotaUser] = useState<string | null>(null);
  const [phase4, setPhase4] = useState<HostingPhase4Overview | null>(null);
  const [phase4Error, setPhase4Error] = useState<string | null>(null);
  const [phase4Busy, setPhase4Busy] = useState(false);

  const hostingExists = Boolean(data?.hosting?.some((h) => h.id === params.id));

  useEffect(() => {
    if (loading || !hostingExists) return;
    let cancelled = false;
    (async () => {
      try {
        setPhase4Error(null);
        const res = await apiRequest<HostingPhase4Overview>(
          `/api/portal/hosting/${encodeURIComponent(params.id)}/phase4`,
        );
        if (!cancelled) setPhase4(res);
      } catch (err) {
        if (!cancelled) {
          setPhase4Error(
            err instanceof Error ? err.message : "Unable to load provider data",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, hostingExists, params.id]);

  if (loading) return <DashboardLoadingState />;
  const hosting = data?.hosting.find((h) => h.id === params.id);
  if (!data || !hosting) {
    return (
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center space-y-3">
        <p className="text-sm text-[#666666]">Hosting subscription not found.</p>
        <Link
          href="/dashboard/hosting"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#111111]"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Web Hosting
        </Link>
      </div>
    );
  }

  const mailboxes = (phase4?.email.mailboxes ?? []).length > 0
    ? (phase4?.email.mailboxes ?? []).map((m) => ({
        id: m.email,
        address: m.email,
        usedMb: m.usedMb ?? 0,
        quotaMb: m.quotaMb ?? 0,
        status: "Active" as const,
      }))
    : data.mailboxes.filter((m) => m.hostingId === hosting.id);
  const databases = data.databases.filter((d) => d.hostingId === hosting.id);
  const ftpAccounts = phase4?.ftp.items ?? [];
  const certs = data.sslCertificates.filter(
    (s) => s.hostingId === hosting.id || s.domain === hosting.primaryDomain
  );
  const backups = data.backups.filter((b) => b.serviceId === hosting.id);

  const refreshPhase4 = async () => {
    try {
      setPhase4Error(null);
      setPhase4Busy(true);
      const res = await apiRequest<HostingPhase4Overview>(
        `/api/portal/hosting/${encodeURIComponent(hosting.id)}/phase4`,
      );
      setPhase4(res);
    } catch (err) {
      setPhase4Error(
        err instanceof Error ? err.message : "Unable to load provider data",
      );
    } finally {
      setPhase4Busy(false);
    }
  };

  const openSso = async (target: "panel" | "webmail" | "phpmyadmin") => {
    try {
      const res = await apiRequest<{ data?: { redirectPath?: string } }>(
        "/api/portal/action",
        {
          method: "POST",
          body: { action: "hosting.sso", hostingId: hosting.id, target },
        },
      );
      const redirectPath = res.data?.redirectPath;
      if (!redirectPath) {
        showToast("Unable to create a one-time session link.", "error");
        return;
      }
      const apiBase =
        process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
      window.location.assign(new URL(redirectPath, apiBase).toString());
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Unable to open control panel.",
        "error",
      );
    }
  };

  const providerAction = async (payload: Record<string, unknown>) => {
    const ok = await runAction(payload);
    if (ok) await refreshPhase4();
  };

  const tabs: { key: HostingTab; label: string }[] = [
    { key: "overview", label: "Overview" },
    { key: "websites", label: "Websites" },
    { key: "emails", label: "Email Accounts" },
    { key: "databases", label: "Databases" },
    { key: "ftp", label: "FTP Accounts" },
    { key: "ssl", label: "SSL Certificates" },
    { key: "backups", label: "Backups" },
    { key: "access", label: "Access Information" },
  ];

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/hosting"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#666666] hover:text-[#111111]"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Web Hosting
      </Link>

      <PageHeader
        title={hosting.planName}
        subtitle={`${hosting.primaryDomain}${hosting.serverName ? ` • ${hosting.serverName}` : ""}`}
        showDemoBadge={hosting.isDemo}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={hosting.status} />
            <button
              type="button"
              onClick={() => void openSso("panel")}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
            >
              Control Panel <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        }
      />

      <div className="flex items-center gap-1 border-b border-[#EAEAEA] overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap cursor-pointer ${
              tab === t.key
                ? "border-[#111111] text-[#111111]"
                : "border-transparent text-[#666666] hover:text-[#111111]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1 — Overview */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#111111]">
              Subscription Overview
            </h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-[#666666]">Package</dt>
                <dd className="font-medium mt-0.5">{hosting.planName}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#666666]">Primary Domain</dt>
                <dd className="font-mono text-xs mt-0.5">
                  {hosting.primaryDomain}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#666666]">Server Location</dt>
                <dd className="mt-0.5">{hosting.serverLocation}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#666666]">IP Address</dt>
                <dd className="font-mono text-xs mt-0.5">{hosting.ipAddress}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#666666]">Creation Date</dt>
                <dd className="mt-0.5">{hosting.createdAt}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#666666]">Next Renewal</dt>
                <dd className="font-medium mt-0.5">{hosting.renewsAt}</dd>
              </div>
            </dl>

            <div className="pt-4 border-t border-[#EAEAEA] grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  label: `Disk Usage${hosting.softQuota ? " (Estimated Soft Quota)" : ""}`,
                  used: `${hosting.diskUsedGb} GB`,
                  limit: `${hosting.diskLimitGb} GB`,
                  pct: Math.round((hosting.diskUsedGb / hosting.diskLimitGb) * 100),
                },
                {
                  label: "Monthly Traffic",
                  used: `${hosting.trafficUsedGb} GB`,
                  limit: `${hosting.trafficLimitGb} GB`,
                  pct: Math.round((hosting.trafficUsedGb / hosting.trafficLimitGb) * 100),
                },
                {
                  label: "Email Accounts",
                  used: `${hosting.mailboxesUsed}`,
                  limit: `${hosting.mailboxesLimit}`,
                  pct: Math.round((hosting.mailboxesUsed / hosting.mailboxesLimit) * 100),
                },
                {
                  label: "Databases",
                  used: `${hosting.databasesUsed}`,
                  limit: `${hosting.databasesLimit}`,
                  pct: Math.round((hosting.databasesUsed / hosting.databasesLimit) * 100),
                },
              ].map((m) => (
                <div key={m.label} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#666666]">{m.label}</span>
                    <span className="font-medium text-[#111111]">
                      {m.used} / {m.limit}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#EFEFEF] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#111111]"
                      style={{ width: `${Math.min(100, m.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#111111]">
              Quick Actions
            </h2>
            <div className="space-y-2">
              <Link
                href={`/dashboard/dns?domain=${encodeURIComponent(hosting.primaryDomain)}`}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] hover:bg-white text-xs font-medium"
              >
                <Network className="w-4 h-4 text-[#666666]" /> Manage DNS
              </Link>
              <button
                type="button"
                onClick={() => setTab("emails")}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] hover:bg-white text-xs font-medium cursor-pointer text-left"
              >
                <Mail className="w-4 h-4 text-[#666666]" /> Manage Email
              </button>
              <button
                type="button"
                onClick={() => setTab("ssl")}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] hover:bg-white text-xs font-medium cursor-pointer text-left"
              >
                <ShieldCheck className="w-4 h-4 text-[#666666]" /> Manage SSL
              </button>
              <Link
                href="/dashboard/support"
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] hover:bg-white text-xs font-medium"
              >
                Request Migration
              </Link>
            </div>
          </div>

          <div className="lg:col-span-3 rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#111111]">
                Live Provider Usage
              </h2>
              <button
                type="button"
                disabled={phase4Busy}
                onClick={() => void refreshPhase4()}
                className="h-8 px-3 rounded-md border border-[#EAEAEA] text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer disabled:opacity-50"
              >
                {phase4Busy ? "Refreshing?" : "Refresh Usage"}
              </button>
            </div>
            {phase4?.provider.lastSync && (
              <p className="text-[10px] text-[#666666] mt-1">
                Provider last synced:{new Date(
                  phase4.provider.lastSync,
                ).toLocaleString()}
              </p>
            )}
            {phase4Error && (
              <p className="text-xs text-[#dc2626]">{phase4Error}</p>
            )}
            {phase4?.usage.error && (
              <p className="text-xs text-[#dc2626]">{phase4.usage.error}</p>
            )}
            {phase4?.usage.current ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {phase4.usage.current.metrics.map((m) => (
                  <div key={m.metric} className="rounded-md border border-[#EAEAEA] p-3">
                    <p className="text-[11px] uppercase text-[#666666]">{m.label}</p>
                    <p className="text-sm font-semibold mt-1">
                      {m.available && m.value !== null
                        ? `${Math.round(m.value * 100) / 100} ${m.unit}`
                        : "Unavailable"}
                    </p>
                    {!m.available && (
                      <p className="text-[11px] text-[#777777] mt-1">
                        {m.reason ?? "Provider did not report this metric."}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#666666]">
                Usage metrics have not been synchronized with the hosting provider yet.
              </p>
            )}
            {phase4 && phase4.history.events.length > 0 && (
              <div className="pt-3 border-t border-[#EAEAEA] space-y-2">
                <h3 className="text-xs font-semibold text-[#111111]">Recent Account History</h3>
                <ul className="space-y-1.5">
                  {phase4.history.events.slice(0, 8).map((ev) => (
                    <li key={ev.id} className="text-xs text-[#666666] flex justify-between gap-2">
                      <span>{ev.title}</span>
                      <span className="font-mono shrink-0">{ev.createdAt.slice(0, 19).replace("T", " ")}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2 — Websites */}
      {tab === "websites" && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await runAction({
                action: "hosting.domainAdd",
                hostingId: hosting.id,
                domain: newSiteDomain,
                kind: newSiteKind,
              });
              if (ok) setNewSiteDomain("");
            }}
            className="rounded-lg border border-[#EAEAEA] bg-white p-4 flex flex-col sm:flex-row gap-3 items-end"
          >
            <div className="flex-1 w-full">
              <label className="block text-xs font-medium text-[#666666] mb-1">
                Domain or Subdomain
              </label>
              <input
                type="text"
                placeholder={`blog.${hosting.primaryDomain}`}
                value={newSiteDomain}
                onChange={(e) => setNewSiteDomain(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#666666] mb-1">
                Type
              </label>
              <select
                value={newSiteKind}
                onChange={(e) =>
                  setNewSiteKind(e.target.value as "Addon" | "Subdomain")
                }
                className="h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm bg-white"
              >
                <option value="Subdomain">Subdomain</option>
                <option value="Addon">Addon Domain</option>
              </select>
            </div>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Website
            </button>
          </form>

          <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                  <th className="px-4 py-3">Website</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Document Root</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {(phase4?.domains.items ?? []).map((d) => (
                  <tr key={d.domain}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold">
                      {d.domain}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#666666]">
                      {d.type}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#666666]">
                      {d.documentRoot ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditDocRootDomain(d.domain);
                          setNewDocumentRoot(d.documentRoot ?? "");
                        }}
                        className="text-xs font-medium text-[#111111] hover:underline cursor-pointer"
                      >
                        Change Root
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDomainRemove({
                            domain: d.domain,
                            kind: d.type.toLowerCase().includes("addon")
                              ? "Addon"
                              : "Subdomain",
                          })
                        }
                        className="text-xs font-medium text-[#dc2626] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
                {(phase4?.domains.items ?? []).length === 0 && phase4?.domains.error === null && (
                  <tr>
                    <td colSpan={4} className="px-4 py-3 text-xs text-[#666666] text-center">
                      No domains on the provider yet. Add an addon domain or subdomain above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3 — Email Accounts */}
      {tab === "emails" && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await runAction({
                action: "hosting.createMailbox",
                hostingId: hosting.id,
                localPart: newMailLocal,
                quotaMb: 1024,
              });
              if (ok) {
                setNewMailLocal("");
                await refreshPhase4();
              }
            }}
            className="rounded-lg border border-[#EAEAEA] bg-white p-4 flex flex-col sm:flex-row gap-3 items-end"
          >
            <div className="flex-1 w-full">
              <label className="block text-xs font-medium text-[#666666] mb-1">
                New Email Address
              </label>
              <div className="flex items-center">
                <input
                  type="text"
                  placeholder="support"
                  value={newMailLocal}
                  onChange={(e) => setNewMailLocal(e.target.value)}
                  className="flex-1 h-9 px-3 rounded-l-lg border border-[#EAEAEA] text-sm"
                />
                <span className="h-9 px-3 bg-[#FAFAFA] border border-l-0 border-[#EAEAEA] rounded-r-lg text-xs text-[#666666] flex items-center">
                  @{hosting.primaryDomain}
                </span>
              </div>
            </div>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
            >
              Create Email Account
            </button>
          </form>

          <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                  <th className="px-4 py-3">Email Address</th>
                  <th className="px-4 py-3">Usage / Quota</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {mailboxes.map((mb) => (
                  <tr key={mb.id}>
                    <td className="px-4 py-3 font-mono text-xs font-medium">
                      {mb.address}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#666666]">
                      {mb.usedMb} MB / {mb.quotaMb} MB
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={mb.status} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setResetPasswordEmail(mb.address);
                          setNewMailPassword("");
                        }}
                        className="text-xs font-medium text-[#111111] hover:underline cursor-pointer"
                      >
                        Set Password
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditQuotaEmail(mb.address);
                          setNewQuotaMb(mb.quotaMb ?? 1024);
                        }}
                        className="text-xs font-medium text-[#111111] hover:underline cursor-pointer"
                      >
                        Set Quota
                      </button>
                      {!phase4?.email.mailboxes && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMailboxId(mb.id)}
                          className="text-xs font-medium text-[#dc2626] hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4 — Databases */}
      {tab === "databases" && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await runAction({
                action: "hosting.createDatabase",
                hostingId: hosting.id,
                name: newDbName,
                type: newDbType,
              });
              if (ok) setNewDbName("");
            }}
            className="rounded-lg border border-[#EAEAEA] bg-white p-4 flex flex-col sm:flex-row gap-3 items-end"
          >
            <div className="flex-1 w-full">
              <label className="block text-xs font-medium text-[#666666] mb-1">
                Database Name (prefixed with {hosting.username}_)
              </label>
              <input
                type="text"
                placeholder="app_db"
                value={newDbName}
                onChange={(e) => setNewDbName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#666666] mb-1">
                Engine
              </label>
              <select
                value={newDbType}
                onChange={(e) =>
                  setNewDbType(
                    e.target.value as "MySQL 8.0" | "PostgreSQL 16" | "Redis 7"
                  )
                }
                className="h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm bg-white"
              >
                <option value="MySQL 8.0">MySQL 8.0</option>
                <option value="PostgreSQL 16">PostgreSQL 16</option>
                <option value="Redis 7">Redis 7</option>
              </select>
            </div>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
            >
              Create Database
            </button>
          </form>

          <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                  <th className="px-4 py-3">Database Name</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {databases.map((db) => (
                  <tr key={db.id}>
                    <td className="px-4 py-3 font-mono text-xs font-medium">
                      {db.name}
                    </td>
                    <td className="px-4 py-3 text-xs">{db.type}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#666666]">
                      {db.username}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#666666]">
                      {db.createdAt}
                    </td>
                    <td className="px-4 py-3 text-right space-x-3">
                      <button
                        type="button"
                        onClick={() => void openSso("phpmyadmin")}
                        className="text-xs font-medium text-[#111111] hover:underline cursor-pointer"
                      >
                        phpMyAdmin
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDbId(db.id)}
                        className="text-xs font-medium text-[#dc2626] hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-[#777777]">
            Security notice: Database passwords are encrypted at rest and never
            displayed in plain text.
          </p>
        </div>
      )}

      {/* Tab 5 — FTP Accounts */}
      {tab === "ftp" && (
        <div className="space-y-4">
          {phase4?.ftp.error && (
            <p className="text-xs text-[#dc2626]">{phase4.ftp.error}</p>
          )}
          {!phase4 ? (
            <p className="text-xs text-[#666666]">Loading FTP accounts?</p>
          ) : phase4.ftp.items.length === 0 ? (
            <p className="text-xs text-[#666666]">
              No FTP accounts reported by the provider.
            </p>
          ) : (
            <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Home Dir</th>
                    <th className="px-4 py-3">Quota</th>
                    <th className="px-4 py-3">Used</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA]">
                  {(ftpAccounts as Array<{ user?: string; homedir?: string; quotaMb?: number | null; usedMb?: number | null; suspended?: boolean }>).map((f) => (
                    <tr key={f.user}>
                      <td className="px-4 py-3 font-mono text-xs font-medium">
                        {f.user}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#666666]">
                        {f.homedir ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#666666]">
                        {f.quotaMb === null ? "Unlimited" : `${f.quotaMb} MB`}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#666666]">
                        {f.usedMb === null ? "—" : `${f.usedMb} MB`}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditFtpHomedirUser(f.user ?? "");
                            setNewFtpHome(f.homedir ?? "public_html");
                          }}
                          className="text-xs font-medium text-[#111111] hover:underline cursor-pointer"
                        >
                          Set Homedir
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditFtpQuotaUser(f.user ?? "");
                            setNewFtpQuota(f.quotaMb ?? 1024);
                          }}
                          className="text-xs font-medium text-[#111111] hover:underline cursor-pointer"
                        >
                          Set Quota
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 5 — SSL Certificates */}
      {tab === "ssl" && (
        <div className="space-y-4">
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#111111]">Provider SSL Status</h2>
            <button
              type="button"
              onClick={() =>
                void providerAction({
                  action: "hosting.sslEnable",
                  hostingId: hosting.id,
                })
              }
              className="h-8 px-3 rounded-md bg-[#111111] text-white text-xs font-medium cursor-pointer"
            >
              Run AutoSSL
            </button>
          </div>
          {phase4Error && <p className="text-xs text-[#dc2626]">{phase4Error}</p>}
          {phase4?.ssl.error && <p className="text-xs text-[#dc2626]">{phase4.ssl.error}</p>}
          {phase4?.ssl.info ? (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div><dt className="text-[#666666]">Domain</dt><dd className="font-mono mt-0.5">{phase4.ssl.info.domain}</dd></div>
              <div><dt className="text-[#666666]">Status</dt><dd className="mt-0.5"><StatusBadge status={phase4.ssl.info.status} /></dd></div>
              <div><dt className="text-[#666666]">Issuer</dt><dd className="mt-0.5">{phase4.ssl.info.issuer ?? "?"}</dd></div>
              <div><dt className="text-[#666666]">Expires</dt><dd className="mt-0.5">{phase4.ssl.info.expiresAt ? phase4.ssl.info.expiresAt.slice(0, 10) : "?"}</dd></div>
              <div><dt className="text-[#666666]">AutoSSL</dt><dd className="mt-0.5">{phase4.ssl.info.autoSslEnabled === true ? "Enabled" : phase4.ssl.info.autoSslEnabled === false ? "Disabled" : "Unknown"}</dd></div>
            </dl>
          ) : (
            <p className="text-xs text-[#666666]">SSL status is not available from the provider.</p>
          )}
        </div>
        <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                <th className="px-4 py-3">Domain</th>
                <th className="px-4 py-3">Certificate Type</th>
                <th className="px-4 py-3">Issued</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {certs.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-mono text-xs font-medium">
                    {c.domain}
                  </td>
                  <td className="px-4 py-3 text-xs">{c.type}</td>
                  <td className="px-4 py-3 text-xs text-[#666666]">
                    {c.issuedAt}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#666666]">
                    {c.expiresAt}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        runAction({ action: "ssl.renew", sslId: c.id })
                      }
                      className="h-8 px-3 rounded-md border border-[#EAEAEA] text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
                    >
                      Renew SSL
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </div>
      )}

      {/* Tab 6 — Backups */}
      {tab === "backups" && (
        <div className="space-y-3">
          <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#111111]">Provider Backups</h2>
            {phase4Error && <p className="text-xs text-[#dc2626]">{phase4Error}</p>}
            {phase4?.backups.error && <p className="text-xs text-[#dc2626]">{phase4.backups.error}</p>}
            {!phase4 ? (
              <p className="text-xs text-[#666666]">Loading provider backup status?</p>
            ) : !phase4.backups.enabled ? (
              <p className="text-xs text-[#666666]">
                Provider backups are not enabled for this account. Restore is only
                advertised after JetBackup reseller permissions are verified.
              </p>
            ) : phase4.backups.items.length === 0 ? (
              <p className="text-xs text-[#666666]">No provider backups found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Size</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAEAEA]">
                    {phase4.backups.items.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2 text-xs">{b.createdAt.slice(0, 19).replace("T", " ")}</td>
                        <td className="px-3 py-2 text-xs">{b.backupType}</td>
                        <td className="px-3 py-2 text-xs">{b.sizeGb} GB</td>
                        <td className="px-3 py-2"><StatusBadge status={b.status} /></td>
                        <td className="px-3 py-2 text-right space-x-2">
                          {phase4.backups.restoreAvailable && (
                            <button
                              type="button"
                              onClick={() => setConfirmProviderRestoreId(b.id)}
                              className="text-xs font-medium hover:underline cursor-pointer"
                            >
                              Restore
                            </button>
                          )}
                          {phase4.backups.downloadAvailable && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const res = await apiRequest<{ data?: { url?: string } }>(
                                    "/api/portal/action",
                                    {
                                      method: "POST",
                                      body: {
                                        action: "hosting.backupDownload",
                                        hostingId: hosting.id,
                                        backupId: b.id,
                                      },
                                    },
                                  );
                                  if (res.data?.url) {
                                    window.location.assign(res.data.url);
                                  }
                                } catch (err) {
                                  showToast(
                                    err instanceof Error ? err.message : "Download unavailable",
                                    "error",
                                  );
                                }
                              }}
                              className="text-xs font-medium hover:underline cursor-pointer"
                            >
                              Download
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {phase4 && phase4.history.restores.length > 0 ? (
              <div className="pt-2 border-t border-[#EAEAEA] space-y-1">
                <p className="text-xs font-semibold">Restore History</p>
                {phase4.history.restores.slice(0, 5).map((r) => (
                  <p key={r.id} className="text-xs text-[#666666]">
                    {r.backupRef} ({r.scope}) ? {r.status}
                    {r.errorMessage ? `: ${r.errorMessage}` : ""}
                  </p>
                ))}
              </div>
            ) : null}
          </div>
          <div className="rounded-lg border border-[#EAEAEA] bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Retention Until</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {backups.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 text-xs">
                      {b.createdAt.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3 text-xs">{b.backupType}</td>
                    <td className="px-4 py-3 text-xs">{b.sizeGb} GB</td>
                    <td className="px-4 py-3 text-xs text-[#666666]">
                      {b.retentionUntil}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={b.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setConfirmRestoreId(b.id)}
                        className="h-8 px-3 rounded-md border border-[#EAEAEA] text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
                      >
                        Restore Backup
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-[#777777]">
            Automated daily backups are retained for 14 days on Business plans
            and 7 days on Student plans.
          </p>
        </div>
      )}

      {/* Tab 7 — Access Information */}
      {tab === "access" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 max-w-2xl space-y-5">
          <dl className="divide-y divide-[#EAEAEA] text-sm">
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">Hosting Username</dt>
              <dd className="font-mono font-medium">{hosting.username}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">FTP Hostname</dt>
              <dd className="font-mono text-xs">{hosting.ftpHost}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">FTP Port</dt>
              <dd className="font-mono text-xs">{hosting.ftpPort}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">Server IP</dt>
              <dd className="font-mono text-xs">{hosting.ipAddress}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#666666]">Nameservers</dt>
              <dd className="font-mono text-xs">
                {hosting.nameservers.join(", ")}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void openSso("panel")}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" /> One-time cPanel Login
            </button>
            <button
              type="button"
              onClick={() => void openSso("webmail")}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-lg border border-[#EAEAEA] text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" /> One-time Webmail Login
            </button>
            <button
              type="button"
              onClick={() => void openSso("phpmyadmin")}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-lg border border-[#EAEAEA] text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
            >
              <Network className="w-3.5 h-3.5" /> One-time phpMyAdmin Login
            </button>
          </div>

          <button
            type="button"
            onClick={() => setConfirmResetFtp(true)}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" /> Reset FTP / Panel Password
          </button>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmRestoreId)}
        title="Restore Hosting Backup?"
        description="Restoring this backup will overwrite current website files and databases with the selected snapshot."
        confirmLabel="Restore Backup"
        destructive
        onCancel={() => setConfirmRestoreId(null)}
        onConfirm={async () => {
          if (!confirmRestoreId) return;
          const id = confirmRestoreId;
          setConfirmRestoreId(null);
          await runAction({ action: "backup.restore", backupId: id });
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteMailboxId)}
        title="Delete This Mailbox?"
        description="The mailbox and all messages stored in it will be permanently deleted. This cannot be undone."
        confirmLabel="Delete Mailbox"
        destructive
        onCancel={() => setConfirmDeleteMailboxId(null)}
        onConfirm={async () => {
          const id = confirmDeleteMailboxId;
          setConfirmDeleteMailboxId(null);
          if (!id) return;
          await runAction({ action: "hosting.deleteMailbox", mailboxId: id });
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteDbId)}
        title="Delete This Database?"
        description="The database and all of its tables and data will be permanently removed. Create a backup before continuing."
        confirmLabel="Delete Database"
        destructive
        onCancel={() => setConfirmDeleteDbId(null)}
        onConfirm={async () => {
          const id = confirmDeleteDbId;
          setConfirmDeleteDbId(null);
          if (!id) return;
          await runAction({ action: "hosting.deleteDatabase", databaseId: id });
        }}
      />

      <ConfirmDialog
        open={Boolean(resetPasswordEmail)}
        title="Set Mailbox Password?"
        description="Enter a new password for this mailbox. It will take effect immediately at the provider."
        confirmLabel="Set Password"
        destructive
        onCancel={() => setResetPasswordEmail(null)}
        onConfirm={async () => {
          if (!resetPasswordEmail || !newMailPassword) return;
          const email = resetPasswordEmail;
          setResetPasswordEmail(null);
          setNewMailPassword("");
          await runAction({
            action: "hosting.emailPassword",
            hostingId: hosting.id,
            email,
            password: newMailPassword,
          });
          await refreshPhase4();
        }}
      >
        <input
          autoFocus
          type="password"
          value={newMailPassword}
          onChange={(e) => setNewMailPassword(e.target.value)}
          placeholder="New password"
          className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm mt-2"
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(editQuotaEmail)}
        title="Set Mailbox Quota?"
        description="Enter the new disk quota in MB for this mailbox."
        confirmLabel="Set Quota"
        onCancel={() => setEditQuotaEmail(null)}
        onConfirm={async () => {
          if (!editQuotaEmail) return;
          const email = editQuotaEmail;
          const quotaMb = Number(newQuotaMb);
          setEditQuotaEmail(null);
          setNewQuotaMb(1024);
          if (!Number.isFinite(quotaMb) || quotaMb < 0) return;
          await runAction({
            action: "hosting.emailQuota",
            hostingId: hosting.id,
            email,
            quotaMb,
          });
          await refreshPhase4();
        }}
      >
        <input
          autoFocus
          type="number"
          value={newQuotaMb}
          onChange={(e) => setNewQuotaMb(Number(e.target.value) || 0)}
          min="0"
          placeholder="Quota (MB)"
          className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm mt-2"
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(confirmDomainRemove)}
        title="Remove This Domain?"
        description="Removing an addon domain or subdomain deletes its document root and content from the provider."
        confirmLabel="Remove Domain"
        destructive
        onCancel={() => setConfirmDomainRemove(null)}
        onConfirm={async () => {
          if (!confirmDomainRemove) return;
          const { domain, kind } = confirmDomainRemove;
          setConfirmDomainRemove(null);
          await runAction({
            action: "hosting.domainRemove",
            hostingId: hosting.id,
            domain,
            kind,
          });
          await refreshPhase4();
        }}
      />

      <ConfirmDialog
        open={Boolean(editDocRootDomain)}
        title="Change Document Root?"
        description="Enter the new document root for this domain."
        confirmLabel="Change Root"
        onCancel={() => setEditDocRootDomain(null)}
        onConfirm={async () => {
          if (!editDocRootDomain) return;
          const domain = editDocRootDomain;
          setEditDocRootDomain(null);
          await runAction({
            action: "hosting.domainDocumentRoot",
            hostingId: hosting.id,
            domain,
            documentRoot: newDocumentRoot,
          });
          setNewDocumentRoot("");
          await refreshPhase4();
        }}
      >
        <input
          autoFocus
          type="text"
          value={newDocumentRoot}
          onChange={(e) => setNewDocumentRoot(e.target.value)}
          placeholder="public_html/example"
          className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm mt-2"
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(confirmProviderRestoreId)}
        title="Restore Provider Backup?"
        description="Restoring this provider backup will overwrite current website files and databases with the selected snapshot. This cannot be undone."
        confirmLabel="Restore Backup"
        destructive
        onCancel={() => setConfirmProviderRestoreId(null)}
        onConfirm={async () => {
          const id = confirmProviderRestoreId;
          setConfirmProviderRestoreId(null);
          if (!id) return;
          await runAction({
            action: "hosting.backupRestore",
            hostingId: hosting.id,
            backupId: id,
            scope: "full",
          });
          await refreshPhase4();
        }}
      />

      <ConfirmDialog
        open={Boolean(editFtpHomedirUser)}
        title="Set FTP Home Directory?"
        description="Enter the new home directory for this FTP account."
        confirmLabel="Set Homedir"
        onCancel={() => setEditFtpHomedirUser(null)}
        onConfirm={async () => {
          if (!editFtpHomedirUser) return;
          const user = editFtpHomedirUser;
          setEditFtpHomedirUser(null);
          await runAction({
            action: "hosting.ftpHomedir",
            hostingId: hosting.id,
            ftpUser: user,
            homedir: newFtpHome,
          });
          setNewFtpHome("public_html");
          await refreshPhase4();
        }}
      >
        <input
          autoFocus
          type="text"
          value={newFtpHome}
          onChange={(e) => setNewFtpHome(e.target.value)}
          placeholder="public_html"
          className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm mt-2"
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(editFtpQuotaUser)}
        title="Set FTP Quota?"
        description="Enter the new disk quota in MB for this FTP account."
        confirmLabel="Set Quota"
        onCancel={() => setEditFtpQuotaUser(null)}
        onConfirm={async () => {
          if (!editFtpQuotaUser) return;
          const user = editFtpQuotaUser;
          const quotaMb = Number(newFtpQuota);
          setEditFtpQuotaUser(null);
          setNewFtpQuota(1024);
          if (!Number.isFinite(quotaMb) || quotaMb < 0) return;
          await runAction({
            action: "hosting.ftpQuota",
            hostingId: hosting.id,
            ftpUser: user,
            quotaMb,
          });
          await refreshPhase4();
        }}
      >
        <input
          autoFocus
          type="number"
          value={newFtpQuota}
          onChange={(e) => setNewFtpQuota(Number(e.target.value) || 0)}
          min="0"
          placeholder="Quota (MB)"
          className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm mt-2"
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmResetFtp}
        title="Reset FTP / Panel Password?"
        description="This invalidates the current FTP and panel credentials for this hosting account. Existing scripts and deploy pipelines will fail until updated."
        confirmLabel="Reset Password"
        destructive
        onCancel={() => setConfirmResetFtp(false)}
        onConfirm={async () => {
          setConfirmResetFtp(false);
          await runAction({
            action: "hosting.resetFtpPassword",
            hostingId: hosting.id,
          });
        }}
      />
    </div>
  );
}
