"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeftRight,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  CreditCard,
  FileText,
  Globe,
  HardDrive,
  HelpCircle,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Search,
  Server,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { usePortal } from "./PortalContext";
import { api } from "@/lib/api-client";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface NavGroup {
  section: string;
  items: NavItem[];
}

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  domains: "My Domains",
  hosting: "Web Hosting",
  vps: "VPS Servers",
  email: "Email Services",
  dns: "DNS Manager",
  ssl: "SSL Certificates",
  backups: "Backups",
  orders: "Orders",
  invoices: "Invoices",
  billing: "Billing",
  "payment-methods": "Payment Methods",
  transactions: "Transactions",
  support: "Support Tickets",
  "knowledge-base": "Knowledge Base",
  settings: "Settings",
  profile: "Profile Settings",
  security: "Security",
  notifications: "Notifications",
};

export default function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { data, runAction } = usePortal();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [sidebarMenuOpen, setSidebarMenuOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileMenuOpen(false);
        setSidebarMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const openTicketsCount =
    data?.tickets.filter((t) => t.status === "Open" || t.status === "Waiting for Customer")
      .length ?? 0;
  const unpaidInvoicesCount =
    data?.invoices.filter((i) => i.status === "Unpaid" || i.status === "Overdue")
      .length ?? 0;

  const navGroups: NavGroup[] = useMemo(
    () => [
      {
        section: "OVERVIEW",
        items: [
          { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
        ],
      },
      {
        section: "MY SERVICES",
        items: [
          { label: "My Domains", href: "/dashboard/domains", icon: Globe },
          { label: "Web Hosting", href: "/dashboard/hosting", icon: Server },
          { label: "VPS Servers", href: "/dashboard/vps", icon: Activity },
          { label: "Email Services", href: "/dashboard/email", icon: Mail },
        ],
      },
      {
        section: "MANAGEMENT",
        items: [
          { label: "DNS Manager", href: "/dashboard/dns", icon: Network },
          {
            label: "SSL Certificates",
            href: "/dashboard/ssl",
            icon: ShieldCheck,
          },
          { label: "Backups", href: "/dashboard/backups", icon: HardDrive },
        ],
      },
      {
        section: "BILLING",
        items: [
          { label: "Orders", href: "/dashboard/orders", icon: ShoppingBag },
          {
            label: "Invoices",
            href: "/dashboard/invoices",
            icon: Receipt,
            badge: unpaidInvoicesCount,
          },
          {
            label: "Payment Methods",
            href: "/dashboard/billing/payment-methods",
            icon: CreditCard,
          },
          {
            label: "Transactions",
            href: "/dashboard/billing/transactions",
            icon: ArrowLeftRight,
          },
        ],
      },
      {
        section: "SUPPORT",
        items: [
          {
            label: "Support Tickets",
            href: "/dashboard/support",
            icon: MessageCircle,
            badge: openTicketsCount,
          },
          {
            label: "Knowledge Base",
            href: "/dashboard/knowledge-base",
            icon: BookOpen,
          },
        ],
      },
      {
        section: "ACCOUNT",
        items: [
          {
            label: "Profile Settings",
            href: "/dashboard/settings/profile",
            icon: User,
          },
          {
            label: "Security",
            href: "/dashboard/settings/security",
            icon: Lock,
          },
          {
            label: "Notifications",
            href: "/dashboard/settings/notifications",
            icon: Bell,
          },
        ],
      },
    ],
    [openTicketsCount, unpaidInvoicesCount]
  );

  const breadcrumbs = useMemo(() => {
    const parts = pathname.split("/").filter(Boolean);
    return parts.map((part, idx) => {
      const href = "/" + parts.slice(0, idx + 1).join("/");
      const label =
        SEGMENT_LABELS[part] ??
        (part.length > 14 ? `${part.slice(0, 12)}…` : part);
      return { label, href, isLast: idx === parts.length - 1 };
    });
  }, [pathname]);

  const searchResults = useMemo(() => {
    if (!data || !searchQuery.trim()) return [];
    const q = searchQuery.trim().toLowerCase();
    const results: { type: string; label: string; sub: string; href: string }[] =
      [];

    data.domains.forEach((d) => {
      if (d.name.toLowerCase().includes(q)) {
        results.push({
          type: "Domain",
          label: d.name,
          sub: `${d.status} • Expires ${d.expiresAt}`,
          href: `/dashboard/domains/${d.id}`,
        });
      }
    });
    data.hosting.forEach((h) => {
      if (
        h.planName.toLowerCase().includes(q) ||
        h.primaryDomain.toLowerCase().includes(q)
      ) {
        results.push({
          type: "Hosting",
          label: h.planName,
          sub: `${h.primaryDomain} • ${h.status}`,
          href: `/dashboard/hosting/${h.id}`,
        });
      }
    });
    data.vps.forEach((v) => {
      if (
        v.name.toLowerCase().includes(q) ||
        v.hostname.toLowerCase().includes(q) ||
        v.publicIp.includes(q)
      ) {
        results.push({
          type: "VPS",
          label: `${v.name} (${v.planName})`,
          sub: `${v.hostname} • ${v.publicIp}`,
          href: `/dashboard/vps/${v.id}`,
        });
      }
    });
    data.invoices.forEach((inv) => {
      if (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.description.toLowerCase().includes(q)
      ) {
        results.push({
          type: "Invoice",
          label: inv.invoiceNumber,
          sub: `${inv.totalDzd.toLocaleString("en-US")} DA • ${inv.status}`,
          href: `/dashboard/invoices/${inv.id}`,
        });
      }
    });
    data.orders.forEach((o) => {
      if (
        o.orderId.toLowerCase().includes(q) ||
        o.product.toLowerCase().includes(q)
      ) {
        results.push({
          type: "Order",
          label: o.orderId,
          sub: `${o.product} • ${o.status}`,
          href: `/dashboard/orders/${o.orderId}`,
        });
      }
    });
    data.tickets.forEach((t) => {
      if (
        t.ticketNumber.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q)
      ) {
        results.push({
          type: "Ticket",
          label: `${t.ticketNumber} — ${t.subject}`,
          sub: `${t.department} • ${t.status}`,
          href: `/dashboard/support/${t.id}`,
        });
      }
    });

    return results.slice(0, 10);
  }, [data, searchQuery]);

  const handleLogout = async () => {
    await api.logout();
    router.replace("/login");
  };

  const fullName = data?.user.fullName ?? "Virtanis Client";
  const email = data?.user.email ?? "client@virtanis.net";
  const initials = fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const SidebarBody = ({ mobile = false }: { mobile?: boolean }) => (
    <div className="flex flex-col h-full bg-[#050505] text-white">
      {/* Top: Brand + Collapse */}
      <div className="h-14 px-4 border-b border-white/10 flex items-center justify-between shrink-0">
        <Link
          href="/dashboard"
          onClick={() => mobile && setMobileOpen(false)}
          className="flex items-center gap-2.5 min-w-0"
        >
          <Image
            src="/logo.png"
            alt="Virtanis Logo"
            width={32}
            height={26}
            priority
            className="object-contain shrink-0"
          />
          {(!collapsed || mobile) && (
            <div className="flex items-baseline gap-1.5 truncate">
              <span
                className="text-base font-bold tracking-wider text-white"
                style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
              >
                VIRTANIS
              </span>
              <span className="text-[10px] font-semibold tracking-widest text-[#ef4444] uppercase">
                HOSTING
              </span>
            </div>
          )}
        </Link>

        {!mobile ? (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="w-7 h-7 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="w-7 h-7 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Customer Account Context */}
      {(!collapsed || mobile) && (
        <div className="px-4 py-3 border-b border-white/10">
          <div className="rounded-lg bg-white/[0.04] border border-white/10 px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {data?.user.companyName || fullName}
              </p>
              <p className="text-[11px] text-zinc-400 truncate">
                {data?.user.id === "usr_demo_virtanis"
                  ? "Demo Account • DZD"
                  : "Client Account • DZD"}
              </p>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          </div>
        </div>
      )}

      {/* Navigation Sections */}
      <nav className="virtanis-sidebar-scroll flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.section} className="space-y-1">
            {(!collapsed || mobile) && (
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                {group.section}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => mobile && setMobileOpen(false)}
                  title={collapsed && !mobile ? item.label : undefined}
                  className={`flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-md text-[13px] transition-colors ${
                    active
                      ? "bg-white/12 text-white font-medium"
                      : "text-zinc-300 hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? "text-white" : "text-zinc-400"
                      }`}
                    />
                    {(!collapsed || mobile) && (
                      <span className="truncate">{item.label}</span>
                    )}
                  </span>
                  {(!collapsed || mobile) &&
                    item.badge !== undefined &&
                    item.badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#dc2626] text-white text-[10px] font-semibold leading-none">
                        {item.badge}
                      </span>
                    )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom: Help + Profile Dropdown */}
      <div className="border-t border-white/10 p-3 space-y-2 shrink-0 relative">
        <Link
          href="/dashboard/support"
          onClick={() => mobile && setMobileOpen(false)}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-400 hover:bg-white/[0.06] hover:text-white"
        >
          <HelpCircle className="w-4 h-4 shrink-0" />
          {(!collapsed || mobile) && <span>Help &amp; Support</span>}
        </Link>

        <div className="relative">
          <button
            type="button"
            onClick={() => setSidebarMenuOpen((o) => !o)}
            className="w-full flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-white/[0.06] transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-white text-[#050505] text-xs font-semibold flex items-center justify-center shrink-0">
                {initials || "VC"}
              </div>
              {(!collapsed || mobile) && (
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">
                    {fullName}
                  </p>
                  <p className="text-[11px] text-zinc-400 truncate">{email}</p>
                </div>
              )}
            </div>
            {(!collapsed || mobile) && (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            )}
          </button>

          {sidebarMenuOpen && (
            <div className="absolute bottom-full left-0 right-0 mb-2 rounded-lg border border-white/15 bg-[#0d0d0d] shadow-lg py-1.5 z-50">
              <Link
                href="/dashboard/settings/profile"
                onClick={() => {
                  setSidebarMenuOpen(false);
                  if (mobile) setMobileOpen(false);
                }}
                className="flex items-center gap-2 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10 hover:text-white"
              >
                <User className="w-3.5 h-3.5 text-zinc-400" />
                Profile Settings
              </Link>
              <Link
                href="/dashboard/settings/security"
                onClick={() => {
                  setSidebarMenuOpen(false);
                  if (mobile) setMobileOpen(false);
                }}
                className="flex items-center gap-2 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10 hover:text-white"
              >
                <Lock className="w-3.5 h-3.5 text-zinc-400" />
                Security
              </Link>
              <div className="my-1 border-t border-white/10" />
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#ef4444] hover:bg-red-500/10 cursor-pointer text-left"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111] flex">
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 z-30 border-r border-white/10 bg-[#050505] transition-all duration-200 ${
          collapsed ? "w-[68px]" : "w-[250px]"
        }`}
      >
        <SidebarBody />
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-[260px] max-w-[85vw] h-full border-r border-white/10 bg-[#050505] z-10">
            <SidebarBody mobile />
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          collapsed ? "lg:pl-[68px]" : "lg:pl-[250px]"
        }`}
      >
        {/* Global Top Header */}
        <header className="sticky top-0 z-20 h-14 bg-white border-b border-[#EAEAEA] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden w-8 h-8 rounded-md border border-[#EAEAEA] flex items-center justify-center text-[#111111] hover:bg-[#FAFAFA] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0 overflow-hidden"
            >
              {breadcrumbs.map((crumb, i) => (
                <React.Fragment key={crumb.href}>
                  {i > 0 && (
                    <ChevronRight className="w-3.5 h-3.5 text-[#999999] shrink-0" />
                  )}
                  {crumb.isLast ? (
                    <span className="font-medium text-[#111111] truncate">
                      {crumb.label}
                    </span>
                  ) : (
                    <Link
                      href={crumb.href}
                      className="text-[#666666] hover:text-[#111111] truncate"
                    >
                      {crumb.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="h-8 px-2.5 sm:px-3 rounded-md border border-[#EAEAEA] bg-[#FAFAFA] hover:bg-[#F3F3F3] text-xs text-[#666666] flex items-center gap-2 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Search...</span>
              <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-white border border-[#EAEAEA] rounded text-[#777777]">
                ⌘K
              </kbd>
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileMenuOpen(false);
                }}
                className="w-8 h-8 rounded-md border border-[#EAEAEA] bg-white hover:bg-[#FAFAFA] flex items-center justify-center text-[#555555] relative cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {((data?.unreadNotificationsCount ?? 0) > 0 ||
                  openTicketsCount > 0 ||
                  unpaidInvoicesCount > 0) && (
                  <span className="w-2 h-2 rounded-full bg-[#dc2626] absolute top-1.5 right-1.5" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-[#EAEAEA] bg-white shadow-lg p-3 z-50">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#EAEAEA]">
                    <span className="text-xs font-semibold text-[#111111]">
                      Notifications ({data?.unreadNotificationsCount ?? 0} unread)
                    </span>
                    <div className="flex items-center gap-2">
                      {(data?.unreadNotificationsCount ?? 0) > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction({ action: "notification.markAllRead" })
                          }
                          className="text-[11px] font-medium text-[#111111] hover:underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                      <Link
                        href="/dashboard/settings/notifications"
                        onClick={() => setNotifOpen(false)}
                        className="text-[11px] text-[#666666] hover:text-[#111111]"
                      >
                        Preferences
                      </Link>
                    </div>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {(data?.notifications ?? []).slice(0, 6).map((n) => (
                      <div
                        key={n.id}
                        className={`rounded-md border px-3 py-2 flex items-start justify-between gap-2 ${
                          n.read
                            ? "bg-[#FAFAFA] border-[#EAEAEA]"
                            : "bg-white border-[#111111]/25"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#111111] truncate">
                            {n.title}
                          </p>
                          <p className="text-[11px] text-[#666666] truncate">
                            {n.message}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction({
                              action: n.read
                                ? "notification.markUnread"
                                : "notification.markRead",
                              notificationId: n.id,
                            })
                          }
                          className="text-[10px] text-[#666666] hover:text-[#111111] shrink-0 cursor-pointer"
                        >
                          {n.read ? "Unread" : "Read"}
                        </button>
                      </div>
                    ))}
                    {(data?.notifications ?? []).length === 0 &&
                      (data?.activities ?? []).slice(0, 4).map((act) => (
                        <div
                          key={act.id}
                          className="rounded-md bg-[#FAFAFA] border border-[#EAEAEA] px-3 py-2"
                        >
                          <p className="text-xs font-medium text-[#111111]">
                            {act.title}
                          </p>
                          <p className="text-[11px] text-[#666666] truncate">
                            {act.detail}
                          </p>
                        </div>
                      ))}
                    {(data?.notifications ?? []).length === 0 &&
                      (!data?.activities || data.activities.length === 0) && (
                        <p className="text-xs text-[#666666] py-3 text-center">
                          No notifications yet.
                        </p>
                      )}
                  </div>
                </div>
              )}
            </div>

            {/* Help Icon */}
            <Link
              href="/dashboard/knowledge-base"
              className="w-8 h-8 rounded-md border border-[#EAEAEA] bg-white hover:bg-[#FAFAFA] flex items-center justify-center text-[#555555]"
              aria-label="Knowledge Base"
            >
              <HelpCircle className="w-4 h-4" />
            </Link>

            {/* Top Header Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="h-8 pl-1 pr-2 rounded-full border border-[#EAEAEA] bg-white hover:bg-[#FAFAFA] flex items-center gap-1.5 cursor-pointer"
              >
                <span className="w-6 h-6 rounded-full bg-[#111111] text-white text-[10px] font-semibold flex items-center justify-center">
                  {initials || "VC"}
                </span>
                <ChevronDown className="w-3 h-3 text-[#666666]" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-[#EAEAEA] bg-white shadow-lg py-1.5 z-50">
                  <div className="px-3 py-2 border-b border-[#EAEAEA]">
                    <p className="text-xs font-semibold text-[#111111] truncate">
                      {fullName}
                    </p>
                    <p className="text-[11px] text-[#777777] truncate">
                      {email}
                    </p>
                  </div>
                  <Link
                    href="/dashboard/settings/profile"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-xs text-[#111111] hover:bg-[#F7F7F7]"
                  >
                    <User className="w-3.5 h-3.5 text-[#666666]" />
                    Profile Settings
                  </Link>
                  <Link
                    href="/dashboard/invoices"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-xs text-[#111111] hover:bg-[#F7F7F7]"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#666666]" />
                    Billing &amp; Invoices
                  </Link>
                  <div className="my-1 border-t border-[#EAEAEA]" />
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#dc2626] hover:bg-red-50 cursor-pointer text-left"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="max-w-[1500px] mx-auto">{children}</div>
        </main>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-[95] bg-black/40 flex items-start justify-center pt-[12vh] p-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-xl border border-[#EAEAEA] bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 h-12 border-b border-[#EAEAEA]">
              <Search className="w-4 h-4 text-[#777777]" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search domains, hosting, VPS, invoices, orders, tickets..."
                className="flex-1 text-sm text-[#111111] placeholder:text-[#888888] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="text-xs text-[#777777] hover:text-[#111111] cursor-pointer"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[#EAEAEA]">
              {!searchQuery.trim() ? (
                <div className="p-6 text-center text-xs text-[#777777]">
                  Type a domain name, server hostname, invoice number, order ID, or ticket subject.
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#777777]">
                  No matching services or records found for &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                searchResults.map((item, idx) => (
                  <button
                    key={`${item.href}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                      router.push(item.href);
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFAFA] text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111111] truncate">
                        {item.label}
                      </p>
                      <p className="text-xs text-[#666666] truncate">
                        {item.sub}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded border border-[#EAEAEA] bg-[#FAFAFA] text-[11px] font-medium text-[#555555] shrink-0">
                      {item.type}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
