"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  FileCheck2,
  FileText,
  Globe,
  HardDrive,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  Layers,
  ListChecks,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Network,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Terminal,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAdmin } from "./AdminContext";
import { api } from "@/lib/api-client";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export default function AdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { data } = useAdmin();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [quickOpen, setQuickOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [sidebarMenuOpen, setSidebarMenuOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
        setQuickOpen(false);
        setProfileOpen(false);
        setSidebarMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pendingVerifications =
    data?.verifications.filter((v) => v.status === "Pending").length ?? 0;
  const failedJobs =
    data?.provisioningJobs.filter((j) => j.status === "Failed").length ?? 0;
  const openTickets =
    data?.tickets.filter((t) => t.status === "Open" || t.status === "Pending")
      .length ?? 0;

  const navGroups: { section: string; items: NavItem[] }[] = useMemo(
    () => [
      {
        section: "01 — OVERVIEW",
        items: [
          { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
        ],
      },
      {
        section: "02 — CUSTOMERS",
        items: [
          { label: "All Customers", href: "/admin/customers", icon: Users },
          {
            label: "Customer Groups",
            href: "/admin/customers/groups",
            icon: Layers,
          },
          {
            label: "Customer Activity",
            href: "/admin/customers/activity",
            icon: Activity,
          },
        ],
      },
      {
        section: "03 — SERVICES",
        items: [
          { label: "All Services", href: "/admin/services", icon: Server },
          { label: "Domains", href: "/admin/domains", icon: Globe },
          { label: "Web Hosting", href: "/admin/hosting", icon: HardDrive },
          { label: "VPS Servers", href: "/admin/vps", icon: Cpu },
          { label: "Email Services", href: "/admin/email", icon: Mail },
          {
            label: "SSL Certificates",
            href: "/admin/ssl",
            icon: ShieldCheck,
          },
          { label: "Backups", href: "/admin/backups", icon: RotateCcw },
        ],
      },
      {
        section: "04 — SALES & BILLING",
        items: [
          { label: "Orders", href: "/admin/orders", icon: ShoppingBag },
          { label: "Invoices", href: "/admin/invoices", icon: Receipt },
          {
            label: "Transactions",
            href: "/admin/transactions",
            icon: ArrowLeftRight,
          },
          {
            label: "Payment Verification",
            href: "/admin/payments/verification",
            icon: FileCheck2,
            badge: pendingVerifications,
          },
          { label: "Refunds", href: "/admin/refunds", icon: RotateCcw },
          {
            label: "Pricing & Packages",
            href: "/admin/products",
            icon: Package,
          },
          {
            label: "Coupons & Promotions",
            href: "/admin/promotions",
            icon: Tag,
          },
        ],
      },
      {
        section: "05 — INFRASTRUCTURE",
        items: [
          {
            label: "Hosting Providers",
            href: "/admin/providers",
            icon: Building2,
          },
          {
            label: "Provider Servers",
            href: "/admin/infrastructure/servers",
            icon: Server,
          },
          {
            label: "Server Monitoring",
            href: "/admin/infrastructure/monitoring",
            icon: Activity,
          },
          {
            label: "Provisioning Queue",
            href: "/admin/infrastructure/provisioning",
            icon: Terminal,
            badge: failedJobs,
          },
          {
            label: "DNS Management",
            href: "/admin/infrastructure/dns",
            icon: Network,
          },
          {
            label: "Resource Usage",
            href: "/admin/infrastructure/resources",
            icon: BarChart3,
          },
        ],
      },
      {
        section: "06 — SUPPORT",
        items: [
          {
            label: "Support Tickets",
            href: "/admin/support",
            icon: MessageCircle,
            badge: openTickets,
          },
          {
            label: "Departments",
            href: "/admin/support/departments",
            icon: Users,
          },
          {
            label: "Knowledge Base",
            href: "/admin/knowledge-base",
            icon: BookOpen,
          },
        ],
      },
      {
        section: "07 — AUTOMATION",
        items: [
          {
            label: "Renewals",
            href: "/admin/automation/renewals",
            icon: CalendarClock,
          },
          {
            label: "Expiration Management",
            href: "/admin/automation/expirations",
            icon: Clock,
          },
          {
            label: "Automated Tasks",
            href: "/admin/automation/tasks",
            icon: ListChecks,
          },
          {
            label: "Notification Templates",
            href: "/admin/automation/notifications",
            icon: Mail,
          },
        ],
      },
      {
        section: "08 — SYSTEM",
        items: [
          {
            label: "Staff & Permissions",
            href: "/admin/staff",
            icon: UserCheck,
          },
          {
            label: "Reports & Analytics",
            href: "/admin/reports",
            icon: BarChart3,
          },
          {
            label: "Activity Logs",
            href: "/admin/system/activity-logs",
            icon: FileText,
          },
          {
            label: "System Settings",
            href: "/admin/system/settings",
            icon: Settings,
          },
          {
            label: "Integrations",
            href: "/admin/system/integrations",
            icon: Plug,
          },
          {
            label: "Security Settings",
            href: "/admin/system/security",
            icon: Shield,
          },
        ],
      },
    ],
    [pendingVerifications, failedJobs, openTickets]
  );

  const searchResults = useMemo(() => {
    if (!data || !searchQuery.trim()) return [];
    const q = searchQuery.trim().toLowerCase();
    const out: { type: string; label: string; sub: string; href: string }[] = [];

    data.customers.forEach((c) => {
      if (c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q)) {
        out.push({ type: "Customer", label: c.name, sub: `${c.id} • ${c.email}`, href: `/admin/customers/${c.id}` });
      }
    });
    data.domains.forEach((d) => {
      if (d.domain.toLowerCase().includes(q)) {
        out.push({ type: "Domain", label: d.domain, sub: `${d.customerName} • ${d.status}`, href: `/admin/domains/${d.id}` });
      }
    });
    data.services.forEach((s) => {
      if (s.name.toLowerCase().includes(q) || s.domainOrHost.toLowerCase().includes(q)) {
        out.push({ type: "Service", label: s.name, sub: `${s.domainOrHost} • ${s.customerName}`, href: `/admin/services` });
      }
    });
    data.orders.forEach((o) => {
      if (o.orderId.toLowerCase().includes(q) || o.product.toLowerCase().includes(q)) {
        out.push({ type: "Order", label: o.orderId, sub: `${o.product} • ${o.amountDzd.toLocaleString("en-US")} DA`, href: `/admin/orders/${o.orderId}` });
      }
    });
    data.invoices.forEach((i) => {
      if (i.invoiceNumber.toLowerCase().includes(q) || i.customerName.toLowerCase().includes(q)) {
        out.push({ type: "Invoice", label: i.invoiceNumber, sub: `${i.customerName} • ${i.status}`, href: `/admin/invoices/${i.id}` });
      }
    });
    data.transactions.forEach((t) => {
      if (t.id.toLowerCase().includes(q) || t.reference.toLowerCase().includes(q)) {
        out.push({ type: "Transaction", label: t.reference, sub: `${t.amountDzd.toLocaleString("en-US")} DA • ${t.paymentMethod}`, href: `/admin/transactions` });
      }
    });
    data.tickets.forEach((t) => {
      if (t.ticketNumber.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q)) {
        out.push({ type: "Ticket", label: `${t.ticketNumber} — ${t.subject}`, sub: `${t.customerName} • ${t.status}`, href: `/admin/support/${t.id}` });
      }
    });

    return out.slice(0, 12);
  }, [data, searchQuery]);

  const breadcrumbs = useMemo(() => {
    const parts = pathname.split("/").filter(Boolean);
    return parts.map((p, idx) => ({
      label: p.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      href: "/" + parts.slice(0, idx + 1).join("/"),
      isLast: idx === parts.length - 1,
    }));
  }, [pathname]);

  const isActive = (href: string) => {
    if (href === "/admin/dashboard") return pathname === "/admin/dashboard";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleLogout = async () => {
    await api.logout();
    router.replace("/login");
  };

  const adminName = data?.currentAdmin.name ?? "Administrator";
  const adminRole = data?.currentAdmin.roleLabel ?? "Super Administrator";

  const SidebarBody = ({ mobile = false }: { mobile?: boolean }) => (
    <div className="flex flex-col h-full bg-[#050505] text-white">
      <div className="h-14 px-4 border-b border-white/10 flex items-center justify-between shrink-0">
        <Link
          href="/admin/dashboard"
          onClick={() => mobile && setMobileOpen(false)}
          className="flex items-center gap-2.5 min-w-0"
        >
          <Image src="/logo.png" alt="Virtanis Logo" width={30} height={24} priority className="object-contain shrink-0" />
          {(!collapsed || mobile) && (
            <div className="flex flex-col leading-none">
              <span className="text-sm font-bold tracking-wider text-white" style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}>
                VIRTANIS
              </span>
              <span className="text-[9px] font-semibold tracking-[0.18em] text-[#ef4444] uppercase mt-0.5">
                ADMINISTRATION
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
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="w-7 h-7 rounded-md hover:bg-white/10 text-zinc-400 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {(!collapsed || mobile) && (
        <div className="px-4 py-2.5 border-b border-white/10">
          <div className="rounded-md bg-white/[0.04] border border-white/10 px-2.5 py-1.5 flex items-center justify-between text-[11px]">
            <span className="font-medium text-zinc-200">Production</span>
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Operational
            </span>
          </div>
        </div>
      )}

      <nav className="virtanis-sidebar-scroll flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {navGroups.map((g) => (
          <div key={g.section} className="space-y-0.5">
            {(!collapsed || mobile) && (
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                {g.section}
              </p>
            )}
            {g.items.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => mobile && setMobileOpen(false)}
                  title={collapsed && !mobile ? item.label : undefined}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-[12.5px] transition-colors border-l-2 ${
                    active
                      ? "border-[#dc2626] bg-white/12 text-white font-medium"
                      : "border-transparent text-zinc-300 hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? "text-white" : "text-zinc-400"}`} />
                    {(!collapsed || mobile) && <span className="truncate">{item.label}</span>}
                  </span>
                  {(!collapsed || mobile) && item.badge !== undefined && item.badge > 0 && (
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

      <div className="border-t border-white/10 p-3 space-y-2 shrink-0 relative">
        <Link
          href="/admin/knowledge-base"
          onClick={() => mobile && setMobileOpen(false)}
          className="flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs text-zinc-400 hover:bg-white/[0.06] hover:text-white"
        >
          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
          {(!collapsed || mobile) && <span>Help Center</span>}
        </Link>

        <div className="relative">
          <button
            type="button"
            onClick={() => setSidebarMenuOpen((o) => !o)}
            className="w-full flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-white/[0.06] cursor-pointer text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-full bg-[#dc2626] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                {adminName.slice(0, 2).toUpperCase()}
              </div>
              {(!collapsed || mobile) && (
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">{adminName}</p>
                  <p className="text-[10px] text-zinc-400 truncate">{adminRole}</p>
                </div>
              )}
            </div>
            {(!collapsed || mobile) && <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />}
          </button>

          {sidebarMenuOpen && (
            <div className="absolute bottom-full left-0 right-0 mb-2 rounded-lg border border-white/15 bg-[#0d0d0d] shadow-xl py-1.5 z-50">
              <Link
                href="/admin/system/security"
                onClick={() => setSidebarMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10"
              >
                <KeyRound className="w-3.5 h-3.5 text-zinc-400" /> Security Settings
              </Link>
              <Link
                href="/dashboard"
                onClick={() => setSidebarMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10"
              >
                <Lock className="w-3.5 h-3.5 text-zinc-400" /> Client Portal View
              </Link>
              <div className="my-1 border-t border-white/10" />
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#ef4444] hover:bg-red-500/10 cursor-pointer text-left"
              >
                <LogOut className="w-3.5 h-3.5" /> Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111] flex">
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 z-30 border-r border-white/10 bg-[#050505] transition-all duration-200 ${
          collapsed ? "w-[68px]" : "w-[260px]"
        }`}
      >
        <SidebarBody />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-[260px] max-w-[85vw] h-full border-r border-white/10 bg-[#050505] z-10">
            <SidebarBody mobile />
          </aside>
        </div>
      )}

      <div className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${collapsed ? "lg:pl-[68px]" : "lg:pl-[260px]"}`}>
        <header className="sticky top-0 z-20 h-14 bg-white border-b border-[#EAEAEA] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden w-8 h-8 rounded-md border border-[#EAEAEA] flex items-center justify-center cursor-pointer"
              aria-label="Open admin menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <nav className="flex items-center gap-1 text-xs min-w-0 overflow-hidden">
              {breadcrumbs.map((b, i) => (
                <React.Fragment key={b.href}>
                  {i > 0 && <ChevronRight className="w-3 h-3 text-[#999999] shrink-0" />}
                  {b.isLast ? (
                    <span className="font-semibold text-[#111111] truncate">{b.label}</span>
                  ) : (
                    <Link href={b.href} className="text-[#666666] hover:text-[#111111] truncate">
                      {b.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="h-8 px-2.5 rounded-md border border-[#EAEAEA] bg-[#FAFAFA] hover:bg-[#F3F3F3] text-xs text-[#666666] flex items-center gap-2 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Search admin...</span>
              <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-white border border-[#EAEAEA] rounded">
                ⌘K
              </kbd>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setQuickOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="h-8 px-2.5 rounded-md bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#ef4444]" />
                <span className="hidden sm:inline">Quick Create</span>
              </button>
              {quickOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-[#EAEAEA] bg-white shadow-lg py-1.5 z-50 text-xs">
                  {[
                    { label: "Add Customer", href: "/admin/customers" },
                    { label: "Create Manual Order", href: "/admin/orders" },
                    { label: "Add Domain", href: "/admin/domains" },
                    { label: "Create Invoice", href: "/admin/invoices" },
                    { label: "Add Hosting Service", href: "/admin/hosting" },
                    { label: "Create Support Ticket", href: "/admin/support" },
                  ].map((q) => (
                    <Link
                      key={q.label}
                      href={q.href}
                      onClick={() => setQuickOpen(false)}
                      className="block px-3.5 py-2 text-[#111111] hover:bg-[#FAFAFA]"
                    >
                      {q.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <Link
              href="/admin/infrastructure/monitoring"
              className="hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-[#EAEAEA] bg-white text-[11px] font-medium text-[#111111]"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              All Systems Online
            </Link>

            <Link
              href="/admin/payments/verification"
              className="w-8 h-8 rounded-md border border-[#EAEAEA] bg-white flex items-center justify-center relative"
              aria-label="Admin Alerts"
            >
              <Bell className="w-3.5 h-3.5 text-[#555555]" />
              {(pendingVerifications > 0 || failedJobs > 0) && (
                <span className="w-2 h-2 rounded-full bg-[#dc2626] absolute top-1.5 right-1.5" />
              )}
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setQuickOpen(false);
                }}
                className="h-8 pl-1 pr-2 rounded-full border border-[#EAEAEA] bg-white flex items-center gap-1.5 cursor-pointer"
              >
                <span className="w-6 h-6 rounded-full bg-[#111111] text-white text-[10px] font-bold flex items-center justify-center">
                  {adminName.slice(0, 2).toUpperCase()}
                </span>
                <ChevronDown className="w-3 h-3 text-[#666666]" />
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-[#EAEAEA] bg-white shadow-lg py-1.5 z-50 text-xs">
                  <div className="px-3 py-2 border-b border-[#EAEAEA]">
                    <p className="font-semibold text-[#111111] truncate">{adminName}</p>
                    <p className="text-[11px] text-[#777777] truncate">{adminRole}</p>
                  </div>
                  <Link href="/admin/system/activity-logs" onClick={() => setProfileOpen(false)} className="block px-3 py-2 hover:bg-[#FAFAFA]">
                    Activity Logs
                  </Link>
                  <Link href="/admin/system/settings" onClick={() => setProfileOpen(false)} className="block px-3 py-2 hover:bg-[#FAFAFA]">
                    System Settings
                  </Link>
                  <button type="button" onClick={handleLogout} className="w-full text-left px-3 py-2 text-[#dc2626] hover:bg-red-50 cursor-pointer">
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <div className="max-w-[1560px] mx-auto">{children}</div>
        </main>
      </div>

      {searchOpen && (
        <div className="fixed inset-0 z-[95] bg-black/45 flex items-start justify-center pt-[12vh] p-4" onClick={() => setSearchOpen(false)}>
          <div className="w-full max-w-xl rounded-xl border border-[#EAEAEA] bg-white shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 px-4 h-12 border-b border-[#EAEAEA]">
              <Search className="w-4 h-4 text-[#777777]" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customers, domains, services, orders, invoices, transactions, tickets..."
                className="flex-1 text-sm focus:outline-none"
              />
              <button type="button" onClick={() => setSearchOpen(false)} className="text-xs text-[#777777] cursor-pointer">
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[#EAEAEA]">
              {!searchQuery.trim() ? (
                <div className="p-6 text-center text-xs text-[#777777]">
                  Search across all Virtanis customers, orders, domains, and support tickets.
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#777777]">No matching results.</div>
              ) : (
                searchResults.map((r, i) => (
                  <button
                    key={`${r.href}-${i}`}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                      router.push(r.href);
                    }}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#FAFAFA] text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111111] truncate">{r.label}</p>
                      <p className="text-xs text-[#666666] truncate">{r.sub}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded border border-[#EAEAEA] bg-[#FAFAFA] text-[10px] font-medium shrink-0">
                      {r.type}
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
