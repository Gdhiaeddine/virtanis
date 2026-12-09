"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Activity, CheckCircle2, RefreshCw, Server, ShieldAlert } from "lucide-react";
import type { Locale } from "../data/translations";
import { api } from "@/lib/api-client";

interface StatusNode {
  id: string;
  name: string;
  location: string;
  type: string;
  status: string;
  cpuPercent: number | null;
  ramPercent: number | null;
  lastCheck: string;
}

interface StatusService {
  name: string;
  status: string;
  uptime: string;
}

interface StatusPayload {
  overall: "operational" | "warning" | "maintenance" | "degraded";
  uptimeSla: string;
  checkedAt: string;
  source: string;
  nodes: StatusNode[];
  services: StatusService[];
}

export default function StatusContent({ locale = "en" }: { locale?: Locale }) {
  const isFr = locale === "fr";
  const [data, setData] = useState<StatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadStatus = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const json = await api.status();
      setData(json as StatusPayload);
    } catch {
      // handle error silently
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus(false);
  }, [loadStatus]);

  const badgeClass = (status: string) => {
    if (status === "Online") return "border-emerald-500/30 bg-emerald-500/10 text-emerald-400";
    if (status === "Warning" || status === "Maintenance")
      return "border-amber-500/30 bg-amber-500/10 text-amber-300";
    return "border-red-500/30 bg-red-500/10 text-[#ef4444]";
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white pt-36 pb-24 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <span className="inline-block text-xs font-semibold uppercase tracking-[0.14em] text-[#ef4444]">
              {isFr ? "SURVEILLANCE INFRASTRUCTURE" : "INFRASTRUCTURE TELEMETRY"}
            </span>
            <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight">
              {isFr ? "État des Services Virtanis" : "Virtanis System Status"}
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              {isFr
                ? "Disponibilité en temps réel de nos nœuds d'hébergement web, VPS KVM, DNS et passerelle DZD."
                : "Live availability across Virtanis web hosting nodes, KVM VPS hypervisors, DNS, and DZD billing."}
            </p>
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadStatus(true)}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-full border border-white/20 bg-white/[0.04] text-xs font-semibold hover:bg-white/10 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {isFr ? "Actualiser" : "Refresh"}
          </button>
        </div>

        {/* Overall Status Banner */}
        <div className="rounded-2xl border border-white/12 bg-[#0a0a0a] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {data?.overall === "degraded" ? (
              <ShieldAlert className="w-6 h-6 text-[#ef4444] shrink-0" />
            ) : (
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
            )}
            <div>
              <h2 className="text-lg font-semibold text-white">
                {loading
                  ? isFr
                    ? "Vérification des nœuds..."
                    : "Checking infrastructure nodes..."
                  : data?.overall === "degraded"
                    ? isFr
                      ? "Perturbation détectée sur un nœud"
                      : "Partial Service Degradation"
                    : isFr
                      ? "Tous les systèmes principaux sont opérationnels"
                      : "All Core Systems Operational"}
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {isFr ? "SLA garanti" : "Target SLA"}: {data?.uptimeSla ?? "99.9%"} •{" "}
                {data?.checkedAt
                  ? `${isFr ? "Mis à jour" : "Checked"} ${data.checkedAt.slice(0, 19).replace("T", " ")} UTC`
                  : ""}
              </p>
            </div>
          </div>
          <Link
            href={isFr ? "/fr/contact" : "/contact"}
            className="text-xs font-semibold text-zinc-300 hover:text-white underline underline-offset-4"
          >
            {isFr ? "Signaler un incident" : "Report an issue"}
          </Link>
        </div>

        {/* Core Platform Services */}
        <section className="rounded-2xl border border-white/12 bg-[#0a0a0a] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/10 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#ef4444]" />
            <h3 className="text-sm font-semibold">
              {isFr ? "Services Plateforme" : "Platform Services"}
            </h3>
          </div>
          <div className="divide-y divide-white/10">
            {(data?.services ?? []).map((svc) => (
              <div
                key={svc.name}
                className="px-6 py-4 flex items-center justify-between gap-4 text-sm"
              >
                <div>
                  <p className="font-medium text-white">{svc.name}</p>
                  <p className="text-xs text-zinc-500">
                    {isFr ? "Disponibilité 30j" : "30-day uptime"}: {svc.uptime}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full border text-xs font-semibold ${badgeClass(svc.status)}`}
                >
                  {svc.status}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Server Nodes */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
            <Server className="w-4 h-4 text-[#ef4444]" />
            {isFr ? "Nœuds d'Infrastructure" : "Infrastructure Nodes"}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(data?.nodes ?? []).map((node) => (
              <div
                key={node.id}
                className="rounded-2xl border border-white/12 bg-[#0a0a0a] p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-semibold text-white">
                      {node.name}
                    </p>
                    <p className="text-xs text-zinc-400">
                      {node.location} • {node.type}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badgeClass(node.status)}`}
                  >
                    {node.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10 text-xs">
                  <div>
                    <span className="text-zinc-500 block">CPU</span>
                    <span className="font-medium text-zinc-200">
                      {node.cpuPercent !== null ? `${node.cpuPercent}%` : "Not available"}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block">RAM</span>
                    <span className="font-medium text-zinc-200">
                      {node.ramPercent !== null ? `${node.ramPercent}%` : "Not available"}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
