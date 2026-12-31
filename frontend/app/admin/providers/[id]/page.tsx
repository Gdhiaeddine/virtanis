"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Database, RefreshCw, Save, Shield } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminBadge, AdminLoadingState, AdminPageHeader } from "../../_components/ui";

const CAPABILITY_KEYS = [
  "whm",
  "uapi",
  "sso",
  "dns",
  "usage",
  "ssl",
  "jetbackup",
  "jetbackupResellerVerified",
  "backupRestore",
  "backupDownload",
] as const;

export default function AdminProviderDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, runAction } = useAdmin();
  const prv = data?.providers.find((p) => p.id === params.id);

  const [name, setName] = useState("");
  const [providerKind, setProviderKind] = useState("plus_datacenter");
  const [hostname, setHostname] = useState("");
  const [location, setLocation] = useState("");
  const [website, setWebsite] = useState("");
  const [connectionStatus, setConnectionStatus] = useState("");
  const [apiStatus, setApiStatus] = useState("");
  const [apiUsername, setApiUsername] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [defaultServer, setDefaultServer] = useState("");
  const [defaultPackage, setDefaultPackage] = useState("");
  const [maxAccounts, setMaxAccounts] = useState("");
  const [maxStorageGb, setMaxStorageGb] = useState("");
  const [nameserversInput, setNameserversInput] = useState("");
  const [acceptingOrders, setAcceptingOrders] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [capabilities, setCapabilities] = useState<Record<string, boolean>>({});

  const [backupAccount, setBackupAccount] = useState("");
  const [enableRestore, setEnableRestore] = useState(false);
  const [enableDownload, setEnableDownload] = useState(false);

  const [pkgName, setPkgName] = useState("");
  const [diskMb, setDiskMb] = useState("");
  const [bandwidthMb, setBandwidthMb] = useState("");
  const [maxWebsites, setMaxWebsites] = useState("");
  const [maxEmail, setMaxEmail] = useState("");
  const [maxDatabases, setMaxDatabases] = useState("");
  const [maxFtp, setMaxFtp] = useState("");

  useEffect(() => {
    if (!prv) return;
    setName(prv.name);
    setProviderKind(prv.providerKind ?? "plus_datacenter");
    setHostname(prv.endpoint ?? "");
    setLocation(prv.location ?? "");
    setWebsite(prv.website ?? "");
    setConnectionStatus(prv.connectionStatus ?? "");
    setApiStatus(prv.apiStatus ?? "");
    setDefaultServer(prv.defaultServer ?? "");
    setDefaultPackage(prv.defaultPackage ?? "");
    setMaxAccounts(prv.maxAccounts != null ? String(prv.maxAccounts) : "");
    setMaxStorageGb(prv.maxStorageGb != null ? String(prv.maxStorageGb) : "");
    setNameserversInput(Array.isArray(prv.nameservers) ? prv.nameservers.join(", ") : "");
    setAcceptingOrders(prv.acceptingOrders !== false);
    setMaintenanceMode(Boolean(prv.maintenanceMode));
    setCapabilities(prv.capabilities ?? {});
  }, [prv]);

  if (loading) return <AdminLoadingState />;
  if (!data || !prv) {
    return <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center text-sm text-[#666666]">Provider not found.</div>;
  }

  const operations = (data.providerOperations ?? []).filter(
    (op) => op.providerId === Number((prv as unknown as { numericId?: number }).numericId) || op.providerName === prv.name
  );

  const optionalNumber = (value: string) => (value.trim() === "" ? undefined : Number(value));

  const saveConfiguration = async () => {
    const ok = await runAction({
      action: "provider.configure",
      providerId: prv.id,
      name,
      providerKind,
      hostname,
      location,
      website,
      connectionStatus,
      apiStatus,
      defaultServer: defaultServer.trim() || null,
      defaultPackage: defaultPackage.trim() || null,
      maxAccounts: maxAccounts.trim() === "" ? null : Number(maxAccounts),
      maxStorageGb: maxStorageGb.trim() === "" ? null : Number(maxStorageGb),
      nameservers: nameserversInput.trim()
        ? nameserversInput.split(",").map((s) => s.trim()).filter(Boolean)
        : null,
      acceptingOrders,
      maintenanceMode,
      capabilities,
      ...(apiUsername.trim() ? { apiUsername: apiUsername.trim() } : {}),
      ...(apiToken.trim() ? { apiToken: apiToken.trim() } : {}),
    });
    if (ok) setApiToken("");
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <Link href="/admin/providers" className="inline-flex items-center gap-1.5 text-xs text-[#666666] hover:text-[#111111]">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Providers
      </Link>

      <AdminPageHeader
        title={prv.name}
        subtitle={`${prv.type} ? ${prv.location}${prv.providerKind ? ` ? ${prv.providerKind}` : ""}`}
        actions={
          <div className="flex items-center gap-2">
            <AdminBadge status={prv.connectionStatus} />
            <button
              type="button"
              onClick={() => runAction({ action: "provider.test", providerId: prv.id })}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded bg-[#111111] text-white text-xs cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Test Connection
            </button>
            <button
              type="button"
              onClick={() => runAction({ action: "provider.discover", providerId: prv.id })}
              className="h-8 px-3 rounded border border-[#EAEAEA] text-xs cursor-pointer"
            >
              Discover Accounts
            </button>
          </div>
        }
      />

      <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-4">
        <h2 className="text-sm font-semibold flex items-center gap-1.5">
          <Shield className="w-4 h-4" /> Provider Configuration (Encrypted &amp; Masked)
        </h2>
        <dl className="divide-y divide-[#EAEAEA]">
          <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Endpoint</dt><dd className="font-mono">{prv.endpoint}</dd></div>
          <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Auth Method</dt><dd>{prv.authMethod}</dd></div>
          <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">API Secret</dt><dd className="font-mono text-[#666666]">{prv.maskedSecret}</dd></div>
          <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Provider Status</dt><dd><AdminBadge status={prv.apiStatus} /></dd></div>
          <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Capacity</dt><dd className="font-mono">{prv.activeServices} / {prv.maxAccounts ?? "∞"} ({prv.acceptingOrders === false ? "Orders Paused" : "Accepting Orders"})</dd></div>
          <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Storage</dt><dd className="font-mono">{prv.allocatedStorageGb ?? 0} / {prv.maxStorageGb != null ? `${prv.maxStorageGb} GB` : "∞"}</dd></div>
          <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Nameservers</dt><dd className="font-mono">{Array.isArray(prv.nameservers) && prv.nameservers.length > 0 ? prv.nameservers.join(", ") : "ns1.virtanis.net, ns2.virtanis.net (default)"}</dd></div>
          <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Maintenance</dt><dd>{prv.maintenanceMode ? "Enabled" : "Disabled"}</dd></div>
          <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Last Successful Sync</dt><dd>{prv.lastSync || "Never"}</dd></div>
        </dl>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EAEAEA]">
          <label className="space-y-1">
            <span className="text-[#666666]">Provider Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">Provider Kind</span>
            <select value={providerKind} onChange={(e) => setProviderKind(e.target.value)} className="w-full h-9 px-3 rounded border border-[#EAEAEA] bg-white">
              <option value="plus_datacenter">Plus Datacenter (WHM)</option>
              <option value="whm">WHM</option>
              <option value="hestiacp">HestiaCP (legacy)</option>
              <option value="proxmox">Proxmox</option>
              <option value="powerdns">PowerDNS</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">WHM Hostname / Endpoint (HTTPS only)</span>
            <input value={hostname} onChange={(e) => setHostname(e.target.value)} placeholder="https://server.example.com:2087" className="w-full h-9 px-3 rounded border border-[#EAEAEA] font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">Location</span>
            <input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">Provider Website</span>
            <input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://provider.example.dz" className="w-full h-9 px-3 rounded border border-[#EAEAEA] font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">Connection Status</span>
            <select value={connectionStatus} onChange={(e) => setConnectionStatus(e.target.value)} className="w-full h-9 px-3 rounded border border-[#EAEAEA]">
              <option value="">Keep current</option>
              <option value="Online">Online</option>
              <option value="Offline">Offline</option>
              <option value="Degraded">Degraded</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">API Status</span>
            <select value={apiStatus} onChange={(e) => setApiStatus(e.target.value)} className="w-full h-9 px-3 rounded border border-[#EAEAEA]">
              <option value="">Keep current</option>
              <option value="Healthy">Healthy</option>
              <option value="Degraded">Degraded</option>
              <option value="Error">Error</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">WHM Reseller API Username</span>
            <input value={apiUsername} onChange={(e) => setApiUsername(e.target.value)} placeholder="Leave blank to keep current" className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">WHM API Token (rotated, never displayed)</span>
            <input type="password" value={apiToken} onChange={(e) => setApiToken(e.target.value)} placeholder="Leave blank to keep current token" autoComplete="new-password" className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">Default Server</span>
            <input value={defaultServer} onChange={(e) => setDefaultServer(e.target.value)} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">Default Package</span>
            <input value={defaultPackage} onChange={(e) => setDefaultPackage(e.target.value)} className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">Max Capacity (Accounts / Users, blank = unlimited)</span>
            <input type="number" min={1} value={maxAccounts} onChange={(e) => setMaxAccounts(e.target.value)} placeholder="Unlimited" className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">Max Storage GB (Optional, blank = unlimited)</span>
            <input type="number" min={1} value={maxStorageGb} onChange={(e) => setMaxStorageGb(e.target.value)} placeholder="Unlimited" className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
          </label>
          <label className="space-y-1">
            <span className="text-[#666666]">Nameservers (Optional, comma-separated)</span>
            <input value={nameserversInput} onChange={(e) => setNameserversInput(e.target.value)} placeholder="ns1.example.com, ns2.example.com" className="w-full h-9 px-3 rounded border border-[#EAEAEA] font-mono" />
          </label>
          <label className="flex items-center gap-2 pt-5">
            <input type="checkbox" checked={acceptingOrders} onChange={(e) => setAcceptingOrders(e.target.checked)} />
            <span>Accepting new orders</span>
          </label>
          <label className="flex items-center gap-2 pt-5">
            <input type="checkbox" checked={maintenanceMode} onChange={(e) => setMaintenanceMode(e.target.checked)} />
            <span>Maintenance mode (block new provisioning)</span>
          </label>
        </div>

        <div className="pt-2 border-t border-[#EAEAEA]">
          <p className="text-[#666666] mb-2">Capabilities (JetBackup stays disabled until reseller permissions are verified)</p>
          <div className="flex flex-wrap gap-3">
            {CAPABILITY_KEYS.map((key) => (
              <label key={key} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(capabilities[key])}
                  onChange={(e) => setCapabilities((prev) => ({ ...prev, [key]: e.target.checked }))}
                />
                <span>{key}</span>
              </label>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void saveConfiguration()}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded bg-[#111111] text-white font-medium cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" /> Save Configuration
        </button>
      </div>

      <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-1.5">
          <Database className="w-4 h-4" /> JetBackup Reseller Verification
        </h2>
        <div className="flex flex-col sm:flex-row gap-2 items-end">
          <label className="flex-1 space-y-1">
            <span className="text-[#666666]">Controlled Reseller Account</span>
            <input value={backupAccount} onChange={(e) => setBackupAccount(e.target.value)} placeholder="cpanel username" className="w-full h-9 px-3 rounded border border-[#EAEAEA]" />
          </label>
          <label className="flex items-center gap-1.5 h-9">
            <input type="checkbox" checked={enableRestore} onChange={(e) => setEnableRestore(e.target.checked)} /> Restore
          </label>
          <label className="flex items-center gap-1.5 h-9">
            <input type="checkbox" checked={enableDownload} onChange={(e) => setEnableDownload(e.target.checked)} /> Download
          </label>
          <button
            type="button"
            onClick={() => runAction({ action: "provider.verifyJetBackup", providerId: prv.id, accountRef: backupAccount, enableRestore, enableDownload })}
            className="h-9 px-4 rounded bg-[#111111] text-white font-medium cursor-pointer"
          >
            Verify
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-3">
        <h2 className="text-sm font-semibold">WHM Packages</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <input value={pkgName} onChange={(e) => setPkgName(e.target.value)} placeholder="Package name" className="h-9 px-3 rounded border border-[#EAEAEA]" />
          <input value={diskMb} onChange={(e) => setDiskMb(e.target.value)} placeholder="Disk MB" className="h-9 px-3 rounded border border-[#EAEAEA]" />
          <input value={bandwidthMb} onChange={(e) => setBandwidthMb(e.target.value)} placeholder="Bandwidth MB" className="h-9 px-3 rounded border border-[#EAEAEA]" />
          <input value={maxWebsites} onChange={(e) => setMaxWebsites(e.target.value)} placeholder="Max websites" className="h-9 px-3 rounded border border-[#EAEAEA]" />
          <input value={maxEmail} onChange={(e) => setMaxEmail(e.target.value)} placeholder="Max email" className="h-9 px-3 rounded border border-[#EAEAEA]" />
          <input value={maxDatabases} onChange={(e) => setMaxDatabases(e.target.value)} placeholder="Max databases" className="h-9 px-3 rounded border border-[#EAEAEA]" />
          <input value={maxFtp} onChange={(e) => setMaxFtp(e.target.value)} placeholder="Max FTP" className="h-9 px-3 rounded border border-[#EAEAEA]" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => runAction({ action: "provider.package.list", providerId: prv.id })}
            className="h-9 px-4 rounded border border-[#EAEAEA] font-medium cursor-pointer"
          >
            List Packages
          </button>
          <button
            type="button"
            onClick={() => runAction({ action: "provider.package.create", providerId: prv.id, name: pkgName, diskMb: optionalNumber(diskMb), bandwidthMb: optionalNumber(bandwidthMb), maxWebsites: optionalNumber(maxWebsites), maxEmail: optionalNumber(maxEmail), maxDatabases: optionalNumber(maxDatabases), maxFtp: optionalNumber(maxFtp) })}
            className="h-9 px-4 rounded border border-[#EAEAEA] font-medium cursor-pointer"
          >
            Create Package
          </button>
          <button
            type="button"
            onClick={() => runAction({ action: "provider.package.update", providerId: prv.id, name: pkgName, diskMb: optionalNumber(diskMb), bandwidthMb: optionalNumber(bandwidthMb), maxWebsites: optionalNumber(maxWebsites), maxEmail: optionalNumber(maxEmail), maxDatabases: optionalNumber(maxDatabases), maxFtp: optionalNumber(maxFtp) })}
            className="h-9 px-4 rounded border border-[#EAEAEA] font-medium cursor-pointer"
          >
            Update Package
          </button>
          <button
            type="button"
            onClick={() => runAction({ action: "provider.package.sync", providerId: prv.id })}
            className="h-9 px-4 rounded bg-[#111111] text-white font-medium cursor-pointer"
          >
            Sync Virtanis Packages
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-3">
        <h2 className="text-sm font-semibold">Provider Operation Log</h2>
        {operations.length === 0 ? (
          <p className="text-[#666666]">No provider operations recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                  <th className="px-3 py-2">Operation</th>
                  <th className="px-3 py-2">Account</th>
                  <th className="px-3 py-2">Service</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Started</th>
                  <th className="px-3 py-2">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {operations.slice(0, 50).map((op) => (
                  <tr key={op.id}>
                    <td className="px-3 py-2 font-mono">{op.operation}</td>
                    <td className="px-3 py-2 font-mono">{op.providerAccountRef ?? "?"}</td>
                    <td className="px-3 py-2 font-mono">{op.internalServiceId ?? "?"}</td>
                    <td className="px-3 py-2"><AdminBadge status={op.status} /></td>
                    <td className="px-3 py-2 text-[#666666]">{op.startedAt.slice(0, 19).replace("T", " ")}</td>
                    <td className="px-3 py-2 text-[#dc2626]">{op.errorCode ? `${op.errorCode}: ${op.errorMessage ?? ""}` : "?"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-3">
        <h2 className="text-sm font-semibold">Package Change History</h2>
        <p className="text-[11px] text-[#666666]">
          Records of WHM package creates and updates from package synchronization.
        </p>
        {(() => {
          const providerNumericId = Number((prv as unknown as { numericId?: number }).numericId);
          const changes = (data.packageChanges ?? []).filter(
            (c: any) => c.providerId === providerNumericId
          );
          if (changes.length === 0) {
            return <p className="text-[#666666]">No package changes recorded yet.</p>;
          }
          return (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FAFAFA] border-b border-[#EAEAEA] text-[11px] uppercase text-[#666666]">
                    <th className="px-3 py-2">Package</th>
                    <th className="px-3 py-2">Change</th>
                    <th className="px-3 py-2">Disk MB</th>
                    <th className="px-3 py-2">Bandwidth MB</th>
                    <th className="px-3 py-2">Websites</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Databases</th>
                    <th className="px-3 py-2">FTP</th>
                    <th className="px-3 py-2">Changed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA]">
                  {changes.slice(0, 50).map((c: any) => (
                    <tr key={c.id}>
                      <td className="px-3 py-2 font-mono">{c.packageName}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            c.changeType === 'CREATED'
                              ? 'bg-emerald-50 text-emerald-700'
                              : c.changeType === 'UPDATED'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-zinc-50 text-zinc-700'
                          }`}
                        >
                          {c.changeType}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono">{c.diskMb}</td>
                      <td className="px-3 py-2 font-mono">{c.bandwidthMb}</td>
                      <td className="px-3 py-2 font-mono">{c.maxWebsites}</td>
                      <td className="px-3 py-2 font-mono">{c.maxEmail}</td>
                      <td className="px-3 py-2 font-mono">{c.maxDatabases}</td>
                      <td className="px-3 py-2 font-mono">{c.maxFtp}</td>
                      <td className="px-3 py-2 text-[#666666]">{c.changedAt.slice(0, 19).replace("T", " ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
