"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Info, Lock, Network, RefreshCw } from "lucide-react";
import { usePortal } from "../../_components/PortalContext";
import {
  ConfirmDialog,
  DashboardLoadingState,
  PageHeader,
  StatusBadge,
} from "../../_components/ui";

type DomainTab =
  | "overview"
  | "nameservers"
  | "dns"
  | "contacts"
  | "renewal"
  | "security";

export default function DomainDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, runAction, showToast } = usePortal();
  const [tab, setTab] = useState<DomainTab>("overview");
  const [nsMode, setNsMode] = useState<"virtanis" | "custom">("virtanis");
  const [customNs1, setCustomNs1] = useState("ns1.custom-dns.net");
  const [customNs2, setCustomNs2] = useState("ns2.custom-dns.net");
  const [confirmUnlock, setConfirmUnlock] = useState(false);
  const [confirmRenew, setConfirmRenew] = useState(false);
  const [confirmTransferOut, setConfirmTransferOut] = useState(false);

  const domain = data?.domains.find((d) => d.id === params.id);
  const [contacts, setContacts] = useState(
    domain?.contacts ?? {
      registrantName: "",
      registrantEmail: "",
      registrantPhone: "",
      organization: "",
      adminEmail: "",
      techEmail: "",
    }
  );

  if (loading) return <DashboardLoadingState />;
  if (!data || !domain) {
    return (
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center space-y-3">
        <p className="text-sm text-[#666666]">Domain not found.</p>
        <Link
          href="/dashboard/domains"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#111111] hover:text-[#dc2626]"
        >
          <ArrowLeft className="w-4 h-4" /> Back to My Domains
        </Link>
      </div>
    );
  }

  const domainDns = data.dnsRecords.filter((r) => r.domainId === domain.id);
  const isDz = domain.tld === ".dz";

  const tabs: { key: DomainTab; label: string }[] = [
    { key: "overview", label: "Overview" },
    { key: "nameservers", label: "Nameservers" },
    { key: "dns", label: "DNS Management" },
    { key: "contacts", label: "Contact Information" },
    { key: "renewal", label: "Renewal" },
    { key: "security", label: "Security" },
  ];

  return (
    <div className="space-y-6">
      <div className="mb-2">
        <Link
          href="/dashboard/domains"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#666666] hover:text-[#111111]"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to My Domains
        </Link>
      </div>

      <PageHeader
        title={domain.name}
        subtitle={`Registrar: ${domain.registrar}`}
        showDemoBadge={domain.isDemo}
        actions={<StatusBadge status={domain.status} />}
      />

      {isDz && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>.dz Registry Notice:</strong> Algeria ccTLD (`.dz`) domains
            are governed by NIC.DZ procedures. Ownership transfers, contact
            modifications, and nameserver changes may require trade register
            documentation or signed authorization.
          </span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#EAEAEA] overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTab(t.key);
              if (t.key === "contacts") setContacts(domain.contacts);
              if (t.key === "nameservers") {
                setNsMode(domain.usingVirtanisNs ? "virtanis" : "custom");
                if (!domain.usingVirtanisNs && domain.nameservers.length >= 2) {
                  setCustomNs1(domain.nameservers[0]);
                  setCustomNs2(domain.nameservers[1]);
                }
              }
            }}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
              tab === t.key
                ? "border-[#111111] text-[#111111]"
                : "border-transparent text-[#666666] hover:text-[#111111]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#111111]">
              Registration Details
            </h2>
            <dl className="divide-y divide-[#EAEAEA] text-sm">
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#666666]">Domain Name</dt>
                <dd className="font-mono font-medium">{domain.name}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#666666]">Status</dt>
                <dd>
                  <StatusBadge status={domain.status} />
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#666666]">Registration Date</dt>
                <dd>{domain.registeredAt}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#666666]">Expiration Date</dt>
                <dd className="font-medium">{domain.expiresAt}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#666666]">Auto-Renewal</dt>
                <dd>{domain.autoRenew ? "Enabled" : "Disabled"}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#111111]">
              Active Nameservers
            </h2>
            <div className="space-y-2">
              {domain.nameservers.map((ns) => (
                <div
                  key={ns}
                  className="px-3 py-2 rounded-md border border-[#EAEAEA] bg-[#FAFAFA] font-mono text-xs text-[#111111]"
                >
                  {ns}
                </div>
              ))}
            </div>
            <p className="text-xs text-[#666666]">
              {domain.usingVirtanisNs
                ? "Using managed Virtanis Anycast DNS nameservers."
                : "Using custom external nameservers."}
            </p>
          </div>
        </div>
      )}

      {tab === "nameservers" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 max-w-2xl space-y-5">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Changing nameservers away from Virtanis will delegate DNS resolution
            to the external provider. Propagation typically takes 1–24 hours.
          </div>

          <div className="space-y-3">
            <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
              <input
                type="radio"
                checked={nsMode === "virtanis"}
                onChange={() => setNsMode("virtanis")}
              />
              Use Virtanis Nameservers (ns1.virtanis.net, ns2.virtanis.net)
            </label>
            <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
              <input
                type="radio"
                checked={nsMode === "custom"}
                onChange={() => setNsMode("custom")}
              />
              Use Custom Nameservers
            </label>
          </div>

          {nsMode === "custom" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#666666] mb-1">
                  Nameserver 1
                </label>
                <input
                  type="text"
                  value={customNs1}
                  onChange={(e) => setCustomNs1(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#666666] mb-1">
                  Nameserver 2
                </label>
                <input
                  type="text"
                  value={customNs2}
                  onChange={(e) => setCustomNs2(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm font-mono"
                />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              runAction({
                action: "domain.updateNameservers",
                domainId: domain.id,
                usingVirtanisNs: nsMode === "virtanis",
                nameservers:
                  nsMode === "virtanis"
                    ? ["ns1.virtanis.net", "ns2.virtanis.net"]
                    : [customNs1, customNs2],
              })
            }
            className="h-9 px-4 rounded-lg bg-[#111111] text-white text-sm font-medium hover:bg-zinc-800 cursor-pointer"
          >
            Save Nameservers
          </button>
        </div>
      )}

      {tab === "dns" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#111111]">
                DNS Record Overview ({domainDns.length})
              </h2>
              <p className="text-xs text-[#666666]">
                Manage A, AAAA, CNAME, MX, TXT, SRV, and CAA records in the DNS
                Manager.
              </p>
            </div>
            <Link
              href={`/dashboard/dns?domain=${encodeURIComponent(domain.name)}`}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-sm font-medium hover:bg-zinc-800"
            >
              <Network className="w-4 h-4" /> Open DNS Manager
            </Link>
          </div>
          <div className="overflow-x-auto border border-[#EAEAEA] rounded-lg">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Value</th>
                  <th className="px-4 py-2.5">TTL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {domainDns.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">
                      {r.type}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs">{r.name}</td>
                    <td className="px-4 py-2.5 font-mono text-xs truncate max-w-xs">
                      {r.value}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#666666]">
                      {r.ttl}s
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "contacts" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runAction({
              action: "domain.updateContacts",
              domainId: domain.id,
              contacts,
            });
          }}
          className="rounded-lg border border-[#EAEAEA] bg-white p-6 max-w-2xl space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(
              [
                ["registrantName", "Registrant Full Name"],
                ["organization", "Organization"],
                ["registrantEmail", "Registrant Email"],
                ["registrantPhone", "Registrant Phone"],
                ["adminEmail", "Administrative Contact Email"],
                ["techEmail", "Technical Contact Email"],
              ] as const
            ).map(([field, label]) => (
              <div key={field}>
                <label className="block text-xs font-medium text-[#666666] mb-1">
                  {label}
                </label>
                <input
                  type="text"
                  value={contacts[field]}
                  onChange={(e) =>
                    setContacts((prev) => ({
                      ...prev,
                      [field]: e.target.value,
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm"
                />
              </div>
            ))}
          </div>
          <button
            type="submit"
            className="h-9 px-4 rounded-lg bg-[#111111] text-white text-sm font-medium hover:bg-zinc-800 cursor-pointer"
          >
            Update Contact Information
          </button>
        </form>
      )}

      {tab === "renewal" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 max-w-xl space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-[#666666]">Annual Renewal Price</p>
              <p className="text-xl font-semibold text-[#111111]">
                {domain.renewalPriceDzd.toLocaleString("en-US")} DA / year
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#666666]">Current Expiration</p>
              <p className="text-sm font-medium text-[#111111]">
                {domain.expiresAt}
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#EAEAEA] flex items-center justify-between">
            <span className="text-sm text-[#111111]">
              Automatic Renewal:{" "}
              <strong>{domain.autoRenew ? "Enabled" : "Disabled"}</strong>
            </span>
            <button
              type="button"
              onClick={() =>
                runAction({
                  action: "domain.toggleAutoRenew",
                  domainId: domain.id,
                })
              }
              className="h-8 px-3 rounded-md border border-[#EAEAEA] text-xs font-medium hover:bg-[#FAFAFA] cursor-pointer"
            >
              {domain.autoRenew ? "Disable" : "Enable"}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setConfirmRenew(true)}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#111111] text-white text-sm font-medium hover:bg-zinc-800 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" /> Renew Domain Now (+1 Year)
          </button>
        </div>
      )}

      {tab === "security" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 max-w-xl space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#111111] flex items-center gap-2">
                <Lock className="w-4 h-4" /> Registrar Transfer Lock
              </h3>
              <p className="text-xs text-[#666666] mt-1">
                Prevents unauthorized domain transfers to another registrar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (domain.transferLock) {
                  setConfirmUnlock(true);
                } else {
                  void runAction({
                    action: "domain.toggleLock",
                    domainId: domain.id,
                  });
                }
              }}
              className={`h-9 px-4 rounded-lg text-xs font-medium cursor-pointer ${
                domain.transferLock
                  ? "border border-[#EAEAEA] bg-white text-[#111111] hover:bg-[#FAFAFA]"
                  : "bg-[#111111] text-white hover:bg-zinc-800"
              }`}
            >
              {domain.transferLock ? "Disable Lock" : "Enable Lock"}
            </button>
          </div>

          <div className="pt-4 border-t border-[#EAEAEA] space-y-2">
            <h3 className="text-sm font-semibold text-[#111111]">
              EPP / Authorization Code &amp; Transfer Out
            </h3>
            {isDz ? (
              <p className="text-xs text-[#666666]">
                `.dz` domains do not use standard EPP codes. Open a Domains
                support ticket for NIC.DZ transfer authorization.
              </p>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#666666]">
                  {domain.transferLock
                    ? "Disable Registrar Transfer Lock above before requesting a transfer-out."
                    : "Your domain is unlocked and eligible for registrar transfer-out."}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      showToast(
                        `EPP authorization code sent to ${domain.contacts.registrantEmail}`
                      )
                    }
                    className="h-9 px-4 rounded-lg border border-[#EAEAEA] bg-white text-xs font-medium text-[#111111] hover:bg-[#FAFAFA] cursor-pointer"
                  >
                    Request Authorization Code
                  </button>
                  <button
                    type="button"
                    disabled={domain.transferLock || domain.status !== "Active"}
                    onClick={() => setConfirmTransferOut(true)}
                    className="h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Request Transfer-Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmUnlock}
        title="Disable Domain Transfer Lock?"
        description={`Disabling the transfer lock on ${domain.name} allows registrar transfer requests to be initiated.`}
        confirmLabel="Disable Lock"
        destructive
        onCancel={() => setConfirmUnlock(false)}
        onConfirm={async () => {
          setConfirmUnlock(false);
          await runAction({
            action: "domain.toggleLock",
            domainId: domain.id,
          });
        }}
      />

      <ConfirmDialog
        open={confirmRenew}
        title={`Renew ${domain.name} for 1 Year?`}
        description={`This will charge the renewal fee (${domain.renewalPriceDzd.toLocaleString("en-US")} DA) and extend the registration expiration by one year.`}
        confirmLabel="Renew Domain"
        onCancel={() => setConfirmRenew(false)}
        onConfirm={async () => {
          setConfirmRenew(false);
          await runAction({ action: "domain.renew", domainId: domain.id });
        }}
      />

      <ConfirmDialog
        open={confirmTransferOut}
        title={`Request Transfer-Out for ${domain.name}?`}
        description="This will generate an EPP authorization code and mark your domain transfer-out request as pending."
        confirmLabel="Request Transfer-Out"
        destructive
        onCancel={() => setConfirmTransferOut(false)}
        onConfirm={async () => {
          setConfirmTransferOut(false);
          await runAction({ action: "domain.transferOut", domainId: domain.id });
        }}
      />
    </div>
  );
}
