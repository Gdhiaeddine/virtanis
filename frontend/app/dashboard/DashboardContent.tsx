"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTranslations, Locale } from "../data/translations";
import { formatPriceDzd } from "../data/hosting-plans";
import { useHostingCatalog } from "@/lib/use-hosting-catalog";
import type {
  OrderRecord,
  PublicUser,
  SubscriptionRecord,
  SupportTicketRecord,
} from "@/lib/store";
import styles from "./DashboardContent.module.css";
import { api, type DashboardResponse, type TicketCreateResponse } from "@/lib/api-client";

interface DashboardContentProps {
  locale?: Locale;
}

type PortalTab = "services" | "orders" | "tickets";

export default function DashboardContent({
  locale = "en",
}: DashboardContentProps) {
  const t = getTranslations(locale).dashboard;
  const plansT = getTranslations(locale).hostingPlans;
  const { plans: webPlans, vpsPlans } = useHostingCatalog();
  const isFr = locale === "fr";
  const router = useRouter();
  const loginPath = isFr ? "/fr/login" : "/login";
  const checkoutPath = isFr ? "/fr/checkout" : "/checkout";

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [activeTab, setActiveTab] = useState<PortalTab>("services");

  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketMessage, setTicketMessage] = useState("");
  const [creatingTicket, setCreatingTicket] = useState(false);

  useEffect(() => {
    let cancelled = false;

    api.dashboard()
      .then((data) => {
        if (!cancelled && data) {
          const typed = data as Record<string, unknown>;
          const user = typed.user as PublicUser | undefined;
          const subscriptions = typed.subscriptions as SubscriptionRecord[] | undefined;
          const orders = typed.orders as OrderRecord[] | undefined;
          const tickets = typed.tickets as SupportTicketRecord[] | undefined;
          if (user) setUser(user);
          if (subscriptions) setSubscriptions(subscriptions);
          if (orders) setOrders(orders);
          if (tickets) setTickets(tickets);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : "Failed to load";
          if (message.includes("401") || message.includes("Unauthorized")) {
            router.replace(loginPath);
            return;
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [loginPath, router]);

  const handleLogout = async () => {
    await api.logout();
    router.push(loginPath);
    router.refresh();
  };

  const handleCreateTicket = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim()) return;
    setCreatingTicket(true);
    try {
      const data = await api.tickets.create({ subject: ticketSubject, message: ticketMessage });
      const typed = data as Record<string, unknown>;
      const ticket = typed.ticket as SupportTicketRecord | undefined;
      if (ticket) {
        setTickets((prev) => [ticket, ...prev]);
        setTicketSubject("");
        setTicketMessage("");
      }
    } finally {
      setCreatingTicket(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <div className="h-48 rounded-2xl border border-white/10 bg-[#0a0a0a] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const activeServicesCount = subscriptions.filter(
    (s) => s.status === "active"
  ).length;
  const openTicketsCount = tickets.filter((tk) => tk.status === "open").length;

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        {/* Top Portal Header */}
        <div className={styles.topBar}>
          <div>
            <span className={styles.eyebrow}>{t.eyebrow}</span>
            <h1 className={styles.title}>
              {t.welcomePrefix} {user.fullName}
            </h1>
            <p className={styles.subtitle}>{t.subtitle}</p>
          </div>

          <div className={styles.topActions}>
            <Button
              asChild
              className="relative text-sm font-semibold rounded-full h-10 p-1 ps-5 pe-12 group transition-all duration-500 hover:ps-12 hover:pe-5 w-fit overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100"
            >
              <Link href={checkoutPath}>
                <span className="relative z-10 transition-all duration-500 font-semibold tracking-tight">
                  {t.orderNewBtn}
                </span>
                <span className="absolute right-1 w-8 h-8 bg-[#dc2626] text-white rounded-full flex items-center justify-center transition-all duration-500 group-hover:right-[calc(100%-36px)] group-hover:rotate-45">
                  <ArrowUpRight size={16} />
                </span>
              </Link>
            </Button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-full border border-white/20 text-xs font-semibold text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <LogOut size={14} />
              <span>{t.logoutBtn}</span>
            </button>
          </div>
        </div>

        {/* Overview Stats */}
        <div className={styles.statsGrid}>
          <div className={styles.statCard}>
            <div className={styles.statValue}>{activeServicesCount}</div>
            <div className={styles.statLabel}>{t.stats.activeServices}</div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statValue}>{orders.length}</div>
            <div className={styles.statLabel}>{t.stats.totalOrders}</div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statValue}>{openTicketsCount}</div>
            <div className={styles.statLabel}>{t.stats.openTickets}</div>
          </div>
          <div className={styles.statCard}>
            <div className="text-[28px] font-bold text-[#ef4444]">99.9%</div>
            <div className={styles.statLabel}>{t.stats.uptime}</div>
          </div>
        </div>

        {/* Portal Tabs */}
        <div className={styles.tabBar} role="tablist">
          {(["services", "orders", "tickets"] as PortalTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`${styles.tabBtn} ${
                activeTab === tab ? styles.tabBtnActive : ""
              }`}
            >
              {t.tabs[tab]}
            </button>
          ))}
        </div>

        {/* Tab 1: Hosting & VPS Services */}
        {activeTab === "services" && (
          <div className={styles.servicesGrid}>
            {subscriptions.length === 0 ? (
              <div className={styles.serviceCard}>
                <p className="text-sm text-zinc-400">{t.emptyServices}</p>
              </div>
            ) : (
              subscriptions.map((sub) => {
                const webSpec = webPlans.find(
                  (p) => p.id === sub.planId
                )?.specs;
                const vpsSpec = vpsPlans.find(
                  (v) => v.id === sub.planId
                )?.specs;

                return (
                  <div key={sub.id} className={styles.serviceCard}>
                    <div className="flex items-start justify-between gap-3 pb-4 border-b border-white/10">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <h2 className="text-xl font-bold text-white">
                            {sub.planName}
                          </h2>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              sub.status === "active"
                                ? "bg-[#22c55e]/20 text-[#4ade80]"
                                : "bg-[#dc2626]/20 text-[#ef4444]"
                            }`}
                          >
                            {t.serviceStatus[sub.status]}
                          </span>
                        </div>
                        <p className="text-sm text-zinc-300 mt-1">
                          {sub.domain}
                        </p>
                      </div>

                      <div className="text-right">
                        <div className="text-lg font-bold text-white">
                          {formatPriceDzd(sub.priceDzd)}{" "}
                          <span className="text-xs text-[#ef4444]">
                            {sub.billingPeriod === "year"
                              ? plansT.perYear
                              : plansT.perMonth}
                          </span>
                        </div>
                        <div className="text-xs text-zinc-500 mt-0.5">
                          {t.renewsLabel}: {sub.renewsAt}
                        </div>
                      </div>
                    </div>

                    {/* Resource Usage Bars */}
                    {webSpec && (
                      <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
                        <div>
                          <div className="flex justify-between text-zinc-300">
                            <span>{t.usage.disk}</span>
                            <span>
                              {sub.usage.diskUsedGb} / {webSpec.diskGb} GB
                            </span>
                          </div>
                          <div className={styles.usageBarTrack}>
                            <div
                              className={styles.usageBarFill}
                              style={{
                                width: `${Math.min(100, (sub.usage.diskUsedGb / webSpec.diskGb) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-zinc-300">
                            <span>{t.usage.mailboxes}</span>
                            <span>
                              {sub.usage.mailboxesUsed} / {webSpec.mailboxes}
                            </span>
                          </div>
                          <div className={styles.usageBarTrack}>
                            <div
                              className={styles.usageBarFill}
                              style={{
                                width: `${Math.min(100, (sub.usage.mailboxesUsed / webSpec.mailboxes) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-zinc-300">
                            <span>{t.usage.databases}</span>
                            <span>
                              {sub.usage.databasesUsed} / {webSpec.databases}
                            </span>
                          </div>
                          <div className={styles.usageBarTrack}>
                            <div
                              className={styles.usageBarFill}
                              style={{
                                width: `${Math.min(100, (sub.usage.databasesUsed / webSpec.databases) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-zinc-300">
                            <span>{t.usage.subdomains}</span>
                            <span>
                              {sub.usage.subdomainsUsed} / {webSpec.subdomains}
                            </span>
                          </div>
                          <div className={styles.usageBarTrack}>
                            <div
                              className={styles.usageBarFill}
                              style={{
                                width: `${Math.min(100, (sub.usage.subdomainsUsed / webSpec.subdomains) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {vpsSpec && (
                      <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl bg-[#121212] p-3 border border-white/10">
                          <span className="text-zinc-400">{t.usage.vcpu}</span>
                          <div className="text-sm font-bold text-white mt-0.5">
                            {vpsSpec.vcpu} vCPU
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#121212] p-3 border border-white/10">
                          <span className="text-zinc-400">{t.usage.ram}</span>
                          <div className="text-sm font-bold text-white mt-0.5">
                            {vpsSpec.ramGb} GB
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#121212] p-3 border border-white/10">
                          <span className="text-zinc-400">{t.usage.nvme}</span>
                          <div className="text-sm font-bold text-white mt-0.5">
                            {sub.usage.diskUsedGb} / {vpsSpec.nvmeGb} GB
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#121212] p-3 border border-white/10">
                          <span className="text-zinc-400">
                            {t.usage.bandwidth}
                          </span>
                          <div className="text-sm font-bold text-white mt-0.5">
                            {vpsSpec.bandwidthTb} TB
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Tab 2: Orders & Invoices */}
        {activeTab === "orders" && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{t.ordersTable.orderId}</th>
                  <th>{t.ordersTable.plan}</th>
                  <th>{t.ordersTable.domain}</th>
                  <th>{t.ordersTable.method}</th>
                  <th>{t.ordersTable.total}</th>
                  <th>{t.ordersTable.status}</th>
                  <th>{t.ordersTable.date}</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((ord) => (
                  <tr key={ord.orderId}>
                    <td className="font-bold text-white">{ord.orderId}</td>
                    <td>{ord.planName}</td>
                    <td>{ord.domainName}</td>
                    <td className="uppercase text-xs text-zinc-400">
                      {ord.paymentMethod}
                    </td>
                    <td className="font-bold text-white">
                      {formatPriceDzd(ord.totalAmountDzd)} DA
                    </td>
                    <td>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          ord.status === "paid"
                            ? "bg-[#22c55e]/20 text-[#4ade80]"
                            : "bg-[#dc2626]/20 text-[#ef4444]"
                        }`}
                      >
                        {ord.status === "paid"
                          ? t.ordersTable.paid
                          : t.ordersTable.pending}
                      </span>
                    </td>
                    <td className="text-zinc-400">
                      {ord.createdAt.slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Support Tickets */}
        {activeTab === "tickets" && (
          <div className={styles.ticketsGrid}>
            <form
              onSubmit={handleCreateTicket}
              className="rounded-2xl border border-white/12 bg-[#0a0a0a] p-6 flex flex-col gap-4"
            >
              <h2 className="text-lg font-bold text-white">
                {t.ticketsSection.newTitle}
              </h2>
              <div>
                <label
                  htmlFor="ticket-subject"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  {t.ticketsSection.subjectLabel}
                </label>
                <input
                  id="ticket-subject"
                  type="text"
                  required
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder={t.ticketsSection.subjectPlaceholder}
                  className="w-full h-11 px-3.5 rounded-xl border border-white/14 bg-[#111111] text-sm text-white outline-none focus:border-[#dc2626]"
                />
              </div>
              <div>
                <label
                  htmlFor="ticket-message"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  {t.ticketsSection.messageLabel}
                </label>
                <textarea
                  id="ticket-message"
                  rows={4}
                  required
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                  placeholder={t.ticketsSection.messagePlaceholder}
                  className="w-full p-3.5 rounded-xl border border-white/14 bg-[#111111] text-sm text-white outline-none focus:border-[#dc2626]"
                />
              </div>
              <button
                type="submit"
                disabled={creatingTicket}
                className="h-11 rounded-full bg-[#dc2626] hover:bg-[#b91c1c] text-white text-sm font-bold cursor-pointer transition-colors"
              >
                {t.ticketsSection.submitBtn}
              </button>
            </form>

            <div className="flex flex-col gap-3">
              {tickets.map((tk) => (
                <div
                  key={tk.id}
                  className="rounded-2xl border border-white/12 bg-[#0a0a0a] p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-white text-sm">
                      {tk.subject}
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        tk.status === "answered"
                          ? "bg-[#22c55e]/20 text-[#4ade80]"
                          : "bg-[#dc2626]/20 text-[#ef4444]"
                      }`}
                    >
                      {tk.status === "answered"
                        ? t.ticketsSection.answeredStatus
                        : t.ticketsSection.openStatus}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                    {tk.message}
                  </p>
                  <span className="block text-[11px] text-zinc-600 mt-3">
                    {tk.createdAt.slice(0, 10)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
