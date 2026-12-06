"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useCallback, useSyncExternalStore, useRef } from "react";
import { Menu, X, ArrowUpRight, ChevronDown } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetTitle,
  SheetClose,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getTranslations, Locale } from "../data/translations";
import { HOSTING_SERVICES } from "../data/hosting-plans";

function subscribeToScroll(callback: () => void) {
  window.addEventListener("scroll", callback, { passive: true });
  return () => window.removeEventListener("scroll", callback);
}

function getScrollSnapshot() {
  return window.scrollY >= 24;
}

function getServerScrollSnapshot() {
  return false;
}

export default function Navbar() {
  const pathname = usePathname();
  const scrolled = useSyncExternalStore(
    subscribeToScroll,
    getScrollSnapshot,
    getServerScrollSnapshot
  );
  const [promoDismissed, setPromoDismissed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<"hosting" | "agency" | null>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [openMenu]);

  const isFr = pathname === "/fr" || pathname.startsWith("/fr/");
  const locale: Locale = isFr ? "fr" : "en";
  const t = getTranslations(locale).navbar;
  const homeBase = isFr ? "/fr" : "/";

  const handleResize = useCallback(() => {
    if (window.innerWidth >= 1024) {
      setMobileOpen(false);
    }
  }, []);

  useEffect(() => {
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, [handleResize]);

  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/fr/dashboard") ||
    pathname.startsWith("/admin") ||
    pathname === "/login" ||
    pathname === "/fr/login"
  ) {
    return null;
  }

  const isAboutPage = pathname === "/about" || pathname === "/fr/about";
  const isSkillsPage = pathname === "/skills" || pathname === "/fr/skills";
  const isProjectsPage = pathname === "/projects" || pathname === "/fr/projects";
  const isServicesPage = pathname === "/services" || pathname === "/fr/services";
  const isContactPage = pathname === "/contact" || pathname === "/fr/contact";
  const isCheckoutPage = pathname === "/checkout" || pathname === "/fr/checkout";
  const isLoginPage = pathname === "/login" || pathname === "/fr/login";
  const isDashboardPage = pathname === "/dashboard" || pathname === "/fr/dashboard";
  const isStatusPage = pathname === "/status" || pathname === "/fr/status";
  const isServiceDetailPage =
    (pathname.startsWith("/services/") && pathname !== "/services") ||
    (pathname.startsWith("/fr/services/") && pathname !== "/fr/services");
  const serviceDetailSlug = isServiceDetailPage
    ? pathname.replace(/^\/(?:fr\/)?services\//, "")
    : "";

  let enHref = "/";
  let frHref = "/fr";

  if (isAboutPage) {
    enHref = "/about";
    frHref = "/fr/about";
  } else if (isSkillsPage) {
    enHref = "/skills";
    frHref = "/fr/skills";
  } else if (isProjectsPage) {
    enHref = "/projects";
    frHref = "/fr/projects";
  } else if (isServiceDetailPage) {
    enHref = `/services/${serviceDetailSlug}`;
    frHref = `/fr/services/${serviceDetailSlug}`;
  } else if (isServicesPage) {
    enHref = "/services";
    frHref = "/fr/services";
  } else if (isContactPage) {
    enHref = "/contact";
    frHref = "/fr/contact";
  } else if (isCheckoutPage) {
    enHref = "/checkout";
    frHref = "/fr/checkout";
  } else if (isLoginPage) {
    enHref = "/login";
    frHref = "/fr/login";
  } else if (isDashboardPage) {
    enHref = "/dashboard";
    frHref = "/fr/dashboard";
  } else if (isStatusPage) {
    enHref = "/status";
    frHref = "/fr/status";
  }

  const closeMenu = () => setMobileOpen(false);

  const contactHref = isFr ? "/fr/contact" : "/contact";
  const checkoutHref = isFr ? "/fr/checkout" : "/checkout";
  const loginHref = isFr ? "/fr/login" : "/login";
  const vpsHref = `${homeBase}#pricing-vps`;
  const domainsHref = `${homeBase}#domains`;
  const featuresHref = `${homeBase}#services`;

  const agencyLinks = [
    {
      label: t.agencyMenu.services,
      href: isFr ? "/fr/services" : "/services",
    },
    {
      label: t.agencyMenu.projects,
      href: isFr ? "/fr/projects" : "/projects",
    },
    {
      label: t.agencyMenu.skills,
      href: isFr ? "/fr/skills" : "/skills",
    },
    {
      label: t.agencyMenu.about,
      href: isFr ? "/fr/about" : "/about",
    },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 z-50 w-full">
      {/* Top Announcement Strip (Black / White / Red) */}
      {!promoDismissed && !scrolled && (
        <div className="bg-[#0a0a0a] text-white border-b border-white/10">
          <div className="w-[94%] max-w-[1460px] mx-auto h-9 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 truncate mx-auto sm:mx-0">
              <span className="hidden sm:inline-flex items-center rounded-full bg-[#dc2626] px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase text-white">
                {t.promoBanner.badge}
              </span>
              <span className="font-medium text-zinc-200 truncate">
                {t.promoBanner.text}
              </span>
              <Link
                href={`${homeBase}#pricing`}
                className="font-bold text-white underline underline-offset-4 hover:text-[#ef4444] shrink-0 transition-colors"
              >
                {t.promoBanner.cta}
              </Link>
            </div>
            <button
              type="button"
              onClick={() => setPromoDismissed(true)}
              aria-label="Dismiss announcement"
              className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Sticky Navigation Bar */}
      <div
        className={cn(
          "w-full transition-all duration-300 border-b",
          scrolled
            ? "bg-[#050505]/95 backdrop-blur-xl border-white/15"
            : "bg-[#050505]/80 backdrop-blur-lg border-white/10"
        )}
      >
        <div
          className={cn(
            "w-[94%] max-w-[1460px] mx-auto flex items-center justify-between gap-4 transition-all duration-300",
            scrolled ? "h-16" : "h-[72px]"
          )}
        >
          {/* Left: Brand Logo */}
          <Link
            href={homeBase}
            className="flex items-center gap-2.5 shrink-0"
            onClick={closeMenu}
          >
            <Image
              src="/logo.png"
              alt="Virtanis Logo"
              width={32}
              height={26}
              priority
              className="object-contain"
            />
            <span className="text-base sm:text-lg font-bold tracking-wider text-white">
              VIRTANIS
            </span>
          </Link>

          {/* Center: Clean Text Navigation & Per-Tab Positioned Dropdowns */}
          <nav
            ref={navRef}
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-0.5 2xl:gap-1"
          >
            {/* Hosting & Cloud Solutions Dropdown (Anchored below Hosting tab) */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu("hosting")}
              onMouseLeave={() => setOpenMenu(null)}
            >
              <button
                type="button"
                aria-expanded={openMenu === "hosting"}
                onClick={() =>
                  setOpenMenu((prev) => (prev === "hosting" ? null : "hosting"))
                }
                className={cn(
                  "inline-flex h-9 items-center justify-center gap-1 rounded-full px-3 2xl:px-4 py-2 text-[13px] 2xl:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer",
                  openMenu === "hosting"
                    ? "bg-white/10 text-white"
                    : "text-zinc-200 hover:bg-white/10 hover:text-white"
                )}
              >
                <span>{t.items.hosting}</span>
                <ChevronDown
                  size={14}
                  className={cn(
                    "transition-transform duration-200",
                    openMenu === "hosting" && "rotate-180"
                  )}
                />
              </button>

              {openMenu === "hosting" && (
                <div className="absolute left-0 top-full pt-2.5 z-50">
                  <div className="w-[540px] p-5 rounded-2xl bg-[#0d0d0d] text-white shadow-[0_24px_60px_rgba(0,0,0,0.9)]">
                    <div className="pb-3 mb-3 border-b border-white/10">
                      <p className="text-sm font-bold text-white">
                        {t.hostingMenu.title}
                      </p>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {t.hostingMenu.subtitle}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {HOSTING_SERVICES.map((service) => (
                        <Link
                          key={service.id}
                          href={
                            service.id === "web"
                              ? `${homeBase}#pricing`
                              : service.id === "vps"
                                ? `${homeBase}#pricing-vps`
                                : `${homeBase}#service-${service.id}`
                          }
                          onClick={() => setOpenMenu(null)}
                          className={cn(
                            "flex flex-col justify-between rounded-xl p-3.5 transition-colors",
                            service.id === "vps"
                              ? "bg-[#dc2626]/15 hover:bg-[#dc2626]/20"
                              : "bg-[#151515] hover:bg-[#1c1c1c]"
                          )}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-white">
                                {service.title[locale]}
                              </span>
                              <span className="text-[10px] font-bold text-[#ef4444]">
                                {service.tag[locale]}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-400 mt-1.5 line-clamp-2">
                              {service.summary[locale]}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>

                    <div className="mt-3.5 pt-3 border-t border-white/10 flex items-center justify-between">
                      <span className="text-xs text-zinc-400">
                        Web Hosting • KVM VPS • Cloud • Domains
                      </span>
                      <Link
                        href={contactHref}
                        onClick={() => setOpenMenu(null)}
                        className="text-xs font-semibold text-[#ef4444] hover:text-white transition-colors"
                      >
                        {t.hostingMenu.viewAll}
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* VPS */}
            <Link
              href={vpsHref}
              className="inline-flex h-9 items-center justify-center rounded-full px-3 2xl:px-4 py-2 text-[13px] 2xl:text-sm font-semibold text-zinc-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
            >
              {t.items.vps}
            </Link>

            {/* Domains */}
            <Link
              href={domainsHref}
              className="inline-flex h-9 items-center justify-center rounded-full px-3 2xl:px-4 py-2 text-[13px] 2xl:text-sm font-semibold text-zinc-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
            >
              {t.items.domains}
            </Link>

            {/* Infrastructure / Features */}
            <Link
              href={featuresHref}
              className="inline-flex h-9 items-center justify-center rounded-full px-3 2xl:px-4 py-2 text-[13px] 2xl:text-sm font-semibold text-zinc-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
            >
              {t.items.features}
            </Link>

            {/* Agency Secondary Dropdown (Anchored directly below Agency tab) */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu("agency")}
              onMouseLeave={() => setOpenMenu(null)}
            >
              <button
                type="button"
                aria-expanded={openMenu === "agency"}
                onClick={() =>
                  setOpenMenu((prev) => (prev === "agency" ? null : "agency"))
                }
                className={cn(
                  "inline-flex h-9 items-center justify-center gap-1 rounded-full px-3 2xl:px-4 py-2 text-[13px] 2xl:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer",
                  openMenu === "agency"
                    ? "bg-white/10 text-white"
                    : "text-zinc-300 hover:bg-white/10 hover:text-white"
                )}
              >
                <span>{t.items.agency}</span>
                <ChevronDown
                  size={14}
                  className={cn(
                    "transition-transform duration-200",
                    openMenu === "agency" && "rotate-180"
                  )}
                />
              </button>

              {openMenu === "agency" && (
                <div className="absolute left-0 top-full pt-2.5 z-50">
                  <div className="w-[230px] p-2 rounded-2xl bg-[#0d0d0d] text-white shadow-[0_24px_60px_rgba(0,0,0,0.9)] flex flex-col gap-1">
                    {agencyLinks.map(({ label, href }) => (
                      <Link
                        key={href}
                        href={href}
                        onClick={() => setOpenMenu(null)}
                        className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-zinc-200 hover:bg-[#1a1a1a] hover:text-white transition-colors"
                      >
                        {label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Support */}
            <Link
              href={contactHref}
              className={cn(
                "inline-flex h-9 items-center justify-center rounded-full px-3 2xl:px-4 py-2 text-[13px] 2xl:text-sm font-semibold transition-colors whitespace-nowrap",
                isContactPage
                  ? "bg-white/15 text-white"
                  : "text-zinc-200 hover:bg-white/10 hover:text-white"
              )}
            >
              {t.items.support}
            </Link>
          </nav>

          {/* Right: Language Switcher + Client Area + Primary Button + Mobile Trigger */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Language Switcher */}
            <div
              className="hidden sm:flex items-center bg-white/[0.04] border border-white/15 rounded-full p-1 text-xs font-bold gap-0.5"
              role="group"
              aria-label={t.switchAria}
            >
              <Link
                href={enHref}
                className={cn(
                  "px-2.5 py-1.5 rounded-full transition-colors leading-none",
                  !isFr
                    ? "bg-white text-black font-bold"
                    : "text-zinc-300 hover:text-white font-medium"
                )}
                aria-current={!isFr ? "page" : undefined}
              >
                EN
              </Link>
              <Link
                href={frHref}
                className={cn(
                  "px-2.5 py-1.5 rounded-full transition-colors leading-none",
                  isFr
                    ? "bg-white text-black font-bold"
                    : "text-zinc-300 hover:text-white font-medium"
                )}
                aria-current={isFr ? "page" : undefined}
              >
                FR
              </Link>
            </div>

            {/* Client Area Button */}
            <Button
              asChild
              variant="outline"
              className="hidden xl:inline-flex h-10 px-4 rounded-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white font-semibold text-xs 2xl:text-sm whitespace-nowrap"
            >
              <Link href={loginHref}>{t.loginCta}</Link>
            </Button>

            {/* Primary CTA Button (Hero-01 sliding circle style) */}
            <Button
              asChild
              className="hidden md:inline-flex relative text-sm font-semibold rounded-full h-10 p-1 ps-5 pe-12 group transition-all duration-500 hover:ps-12 hover:pe-5 w-fit overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100 whitespace-nowrap"
            >
              <Link href={checkoutHref}>
                <span className="relative z-10 transition-all duration-500 font-semibold tracking-tight">
                  {t.cta}
                </span>
                <span className="absolute right-1 w-8 h-8 bg-[#dc2626] text-white rounded-full flex items-center justify-center transition-all duration-500 group-hover:right-[calc(100%-36px)] group-hover:rotate-45">
                  <ArrowUpRight size={16} />
                </span>
              </Link>
            </Button>

            {/* Mobile Sheet Trigger */}
            <div className="lg:hidden">
              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetTrigger asChild>
                  <button
                    type="button"
                    aria-label="Toggle navigation menu"
                    className="rounded-full border border-white/15 bg-white/5 p-2 text-white hover:bg-white/10 transition cursor-pointer"
                  >
                    <Menu width={20} height={20} />
                    <span className="sr-only">Menu</span>
                  </button>
                </SheetTrigger>

                <SheetContent
                  showCloseButton={false}
                  side="right"
                  className="w-full sm:w-96 p-0 border-l border-white/10 bg-[#050505] text-white flex flex-col justify-between overflow-y-auto"
                >
                  <div>
                    <div className="flex items-center justify-between p-5 border-b border-white/10">
                      <Link
                        href={homeBase}
                        className="flex items-center gap-2.5"
                        onClick={closeMenu}
                      >
                        <Image
                          src="/logo.png"
                          alt="Virtanis"
                          width={28}
                          height={24}
                          priority
                        />
                        <span className="font-bold tracking-wider text-sm text-white">
                          VIRTANIS
                        </span>
                      </Link>
                      <SheetClose asChild>
                        <button
                          type="button"
                          aria-label="Close navigation menu"
                          className="rounded-full border border-white/15 bg-white/5 p-2 text-white hover:bg-white/10 transition cursor-pointer"
                        >
                          <X width={16} height={16} />
                        </button>
                      </SheetClose>
                    </div>

                    <div className="flex flex-col gap-6 px-5 py-6">
                      <SheetTitle className="sr-only">Menu</SheetTitle>

                      {/* Hosting & Cloud Solutions Quick List */}
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-3">
                          {t.hostingMenu.title}
                        </p>
                        <div className="grid grid-cols-2 gap-2.5">
                          {HOSTING_SERVICES.map((service) => (
                            <Link
                              key={service.id}
                              href={`${homeBase}#service-${service.id}`}
                              onClick={closeMenu}
                              className={cn(
                                "rounded-xl p-3 transition-colors",
                                service.id === "vps"
                                  ? "bg-[#dc2626]/15"
                                  : "bg-[#121212] hover:bg-[#1a1a1a]"
                              )}
                            >
                              <div className="text-sm font-bold text-white">
                                {service.title[locale]}
                              </div>
                              <div className="text-[11px] font-semibold text-[#ef4444] mt-1">
                                {service.tag[locale]}
                              </div>
                            </Link>
                          ))}
                        </div>
                      </div>

                      {/* Primary Links */}
                      <div className="flex flex-col gap-1 border-t border-white/10 pt-4">
                        <Link
                          href={vpsHref}
                          onClick={closeMenu}
                          className="py-2.5 text-base font-semibold text-zinc-100 hover:text-white"
                        >
                          {t.items.vps}
                        </Link>
                        <Link
                          href={domainsHref}
                          onClick={closeMenu}
                          className="py-2.5 text-base font-semibold text-zinc-100 hover:text-white"
                        >
                          {t.items.domains}
                        </Link>
                        <Link
                          href={featuresHref}
                          onClick={closeMenu}
                          className="py-2.5 text-base font-semibold text-zinc-100 hover:text-white"
                        >
                          {t.items.features}
                        </Link>
                        <Link
                          href={contactHref}
                          onClick={closeMenu}
                          className="py-2.5 text-base font-semibold text-zinc-100 hover:text-white"
                        >
                          {t.items.support}
                        </Link>
                      </div>

                      {/* Agency Secondary Links */}
                      <div className="border-t border-white/10 pt-4">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                          {t.items.agency}
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          {agencyLinks.map(({ label, href }) => (
                            <Link
                              key={href}
                              href={href}
                              onClick={closeMenu}
                              className="rounded-lg bg-[#121212] px-3 py-2 text-xs font-medium text-zinc-300 hover:text-white hover:bg-[#1c1c1c]"
                            >
                              {label}
                            </Link>
                          ))}
                        </div>
                      </div>

                      {/* Language Switcher */}
                      <div className="flex items-center justify-between border-t border-white/10 pt-4">
                        <span className="text-xs text-zinc-400 uppercase tracking-wider font-semibold">
                          Language
                        </span>
                        <div className="flex bg-white/[0.04] border border-white/15 rounded-full p-1 text-xs font-bold gap-1">
                          <Link
                            href={enHref}
                            onClick={closeMenu}
                            className={cn(
                              "px-3 py-1.5 rounded-full transition-colors",
                              !isFr ? "bg-white text-black" : "text-zinc-300"
                            )}
                          >
                            EN
                          </Link>
                          <Link
                            href={frHref}
                            onClick={closeMenu}
                            className={cn(
                              "px-3 py-1.5 rounded-full transition-colors",
                              isFr ? "bg-white text-black" : "text-zinc-300"
                            )}
                          >
                            FR
                          </Link>
                        </div>
                      </div>

                      {/* Mobile Actions */}
                      <div className="flex flex-col gap-3 pt-2">
                        <Button
                          asChild
                          variant="outline"
                          className="w-full h-11 rounded-full border-white/20 bg-transparent text-white hover:bg-white/10 font-semibold"
                        >
                          <Link href={loginHref} onClick={closeMenu}>
                            {t.loginCta}
                          </Link>
                        </Button>
                        <Button
                          asChild
                          className="relative text-sm font-semibold rounded-full h-11 p-1 ps-6 pe-14 group transition-all duration-500 hover:ps-14 hover:pe-6 w-full justify-between overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100"
                        >
                          <Link href={checkoutHref} onClick={closeMenu}>
                            <span className="relative z-10 font-semibold tracking-tight">
                              {t.cta}
                            </span>
                            <span className="absolute right-1 w-9 h-9 bg-[#dc2626] text-white rounded-full flex items-center justify-center transition-all duration-500 group-hover:right-[calc(100%-40px)] group-hover:rotate-45">
                              <ArrowUpRight size={18} />
                            </span>
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 border-t border-white/10 text-xs text-zinc-500">
                    &copy; {new Date().getFullYear()} Virtanis. All rights reserved.
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
