"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Building2, Plus, RefreshCw } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import { AdminBadge, AdminLoadingState, AdminPageHeader } from "../_components/ui";

export default function AdminProvidersPage() {
  const { data, loading, runAction } = useAdmin();
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState("Web Hosting Panel");
  const [location, setLocation] = useState("Algiers DC-1");
  const [endpoint, setEndpoint] = useState("");
  const [authMethod, setAuthMethod] = useState("API Token");
  const [maxAccounts, setMaxAccounts] = useState("");
  const [maxStorageGb, setMaxStorageGb] = useState("");
  const [nameserversInput, setNameserversInput] = useState("");
  const [acceptingOrders, setAcceptingOrders] = useState(true);
  const [apiUsername, setApiUsername] = useState("");
  const [apiToken, setApiToken] = useState("");

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Hosting Providers"
        subtitle="Manage external infrastructure suppliers and provider adapter connections."
        actions={
          <button
            type="button"
            onClick={() => setShowAdd((s) => !s)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded bg-[#111111] text-white text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#ef4444]" /> Add Provider
          </button>
        }
      />

      {showAdd && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await runAction({
              action: "provider.create",
              name,
              type,
              location,
              endpoint,
              authMethod,
              maxAccounts: maxAccounts.trim() === "" ? null : Number(maxAccounts),
              maxStorageGb: maxStorageGb.trim() === "" ? null : Number(maxStorageGb),
              nameservers: nameserversInput.trim()
                ? nameserversInput.split(",").map((s) => s.trim()).filter(Boolean)
                : null,
              acceptingOrders,
              ...(apiUsername.trim() ? { apiUsername: apiUsername.trim() } : {}),
              ...(apiToken.trim() ? { apiToken: apiToken.trim() } : {}),
            });
            if (ok) {
              setName("");
              setEndpoint("");
              setMaxAccounts("");
              setMaxStorageGb("");
              setNameserversInput("");
              setAcceptingOrders(true);
              setApiUsername("");
              setApiToken("");
              setShowAdd(false);
            }
          }}
          className="rounded-lg border border-[#EAEAEA] bg-white p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Provider Name</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Plus Datacenter" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Type</label>
            <select value={type} onChange={(e) => setType(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs bg-white">
              <option>Web Hosting Panel</option>
              <option>KVM / Cloud</option>
              <option>Domain Registrar</option>
              <option>DNS</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Location</label>
            <input required value={location} onChange={(e) => setLocation(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">API Endpoint</label>
            <input required value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="https://panel.example.com:2087" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Auth Method</label>
            <input required value={authMethod} onChange={(e) => setAuthMethod(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">WHM Username (Optional)</label>
            <input value={apiUsername} onChange={(e) => setApiUsername(e.target.value)} placeholder="reseller_user" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">WHM API Token (Optional)</label>
            <input type="password" value={apiToken} onChange={(e) => setApiToken(e.target.value)} placeholder="••••••••" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs font-mono" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Max Capacity (Accounts)</label>
            <input type="number" min={1} value={maxAccounts} onChange={(e) => setMaxAccounts(e.target.value)} placeholder="Unlimited" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Max Storage GB (Optional)</label>
            <input type="number" min={1} value={maxStorageGb} onChange={(e) => setMaxStorageGb(e.target.value)} placeholder="Unlimited" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#666666] mb-1">Nameservers (Optional)</label>
            <input value={nameserversInput} onChange={(e) => setNameserversInput(e.target.value)} placeholder="ns1.example.com, ns2.example.com" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs font-mono" />
          </div>
          <label className="flex items-center gap-2 h-8 text-xs text-[#111111]">
            <input type="checkbox" checked={acceptingOrders} onChange={(e) => setAcceptingOrders(e.target.checked)} />
            <span>Accepting New Orders</span>
          </label>
          <button type="submit" className="h-8 px-4 rounded bg-[#111111] text-white text-xs font-medium cursor-pointer">
            Save Provider
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {data.providers.map((p) => (
          <div key={p.id} className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded bg-[#FAFAFA] border border-[#EAEAEA] flex items-center justify-center">
                  <Building2 className="w-4 h-4 text-[#111111]" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#111111]">{p.name}</h3>
                  <p className="text-[11px] text-[#666666]">{p.type} • {p.location}</p>
                </div>
              </div>
              <AdminBadge status={p.connectionStatus} />
            </div>

            <div className="text-xs space-y-1 pt-2 border-t border-[#EAEAEA]">
              <p>API Status: <AdminBadge status={p.apiStatus} /></p>
              <p className="text-[#666666]">
                Capacity:{" "}
                <strong className="text-[#111111]">
                  {p.activeServices} / {p.maxAccounts ?? "∞"}
                </strong>{" "}
                <span className={p.acceptingOrders === false ? "text-[#dc2626]" : "text-[#16a34a]"}>
                  ({p.acceptingOrders === false ? "Orders Paused" : "Accepting Orders"})
                </span>
              </p>
              <p className="text-[#666666]">
                Storage:{" "}
                <strong className="text-[#111111]">
                  {p.allocatedStorageGb ?? 0} / {p.maxStorageGb != null ? `${p.maxStorageGb} GB` : "∞"}
                </strong>
              </p>
              <p className="text-[#666666]">Last Sync: {p.lastSync ? p.lastSync.slice(0, 16).replace("T", " ") : "Never"}</p>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Link href={`/admin/providers/${p.id}`} className="flex-1 text-center h-8 leading-8 rounded border border-[#EAEAEA] text-xs font-medium hover:bg-[#FAFAFA]">
                Configure
              </Link>
              <button
                type="button"
                onClick={() => runAction({ action: "provider.test", providerId: p.id })}
                className="inline-flex items-center gap-1 h-8 px-3 rounded bg-[#111111] text-white text-xs font-medium cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Test
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
