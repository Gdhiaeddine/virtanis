"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ArrowUpRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTranslations, Locale } from "../data/translations";
import {
  HOSTING_SERVICES,
  ServiceCategoryId,
  formatPriceDzd,
} from "../data/hosting-plans";
import styles from "./Hero.module.css";
import { api, type DomainCheckResponse } from "@/lib/api-client";

interface HeroSectionProps {
  locale?: Locale;
}

const DOMAIN_TLDS = [".com", ".net", ".org"];

interface DomainItem {
  domain: string;
  tld: string;
  priceDzd: number;
  status: "available" | "taken" | "unknown";
}

export default function HeroSection({ locale = "en" }: HeroSectionProps) {
  const t = getTranslations(locale).hero;
  const isFr = locale === "fr";
  const checkoutHref = isFr ? "/fr/checkout" : "/checkout";

  const heroRef = useRef<HTMLElement>(null);
  const outerRingRef = useRef<HTMLDivElement>(null);
  const innerRingRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  const [activeServiceId, setActiveServiceId] =
    useState<ServiceCategoryId>("web");
  const [domainQuery, setDomainQuery] = useState("");
  const [checkingDomain, setCheckingDomain] = useState(false);
  const [domainResult, setDomainResult] = useState<{
    queryType: "name" | "domain";
    primary: DomainItem;
    alternatives: DomainItem[];
    results: DomainItem[];
  } | null>(null);
  const [domainError, setDomainError] = useState("");
  const [dzNotice, setDzNotice] = useState(false);

  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash;
      const match = hash.match(/^#service-(web|vps|cloud|domains)$/);
      if (match) {
        setActiveServiceId(match[1] as ServiceCategoryId);
      }
    };

    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  // GSAP entrance choreography + kinetic orbit & pointer parallax
  useEffect(() => {
    const heroEl = heroRef.current;
    if (!heroEl) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-hero-stagger]",
        { y: 20, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.65,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "transform",
        }
      );

      if (outerRingRef.current) {
        gsap.to(outerRingRef.current, {
          rotation: 360,
          duration: 54,
          repeat: -1,
          ease: "none",
        });
      }

      if (innerRingRef.current) {
        gsap.to(innerRingRef.current, {
          rotation: -360,
          duration: 38,
          repeat: -1,
          ease: "none",
        });
      }
    }, heroEl);

    const orbitEl = outerRingRef.current?.parentElement;
    if (!orbitEl) {
      return () => ctx.revert();
    }

    const moveX = gsap.quickTo(orbitEl, "x", { duration: 0.8, ease: "power2.out" });
    const moveY = gsap.quickTo(orbitEl, "y", { duration: 0.8, ease: "power2.out" });

    const handlePointerMove = (e: PointerEvent) => {
      const rect = heroEl.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width - 0.5;
      const relY = (e.clientY - rect.top) / rect.height - 0.5;
      moveX(relX * 22);
      moveY(relY * 22);
    };

    heroEl.addEventListener("pointermove", handlePointerMove);

    return () => {
      heroEl.removeEventListener("pointermove", handlePointerMove);
      ctx.revert();
    };
  }, []);

  // GSAP micro-animation when switching service category Click Bytes
  const handleSelectService = (id: ServiceCategoryId) => {
    setActiveServiceId(id);
    if (
      summaryRef.current &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      gsap.fromTo(
        summaryRef.current,
        { y: 8, opacity: 0.35 },
        { y: 0, opacity: 1, duration: 0.32, ease: "power2.out", clearProps: "transform" }
      );
    }
  };

  const activeService =
    HOSTING_SERVICES.find((s) => s.id === activeServiceId) ??
    HOSTING_SERVICES[0];

  const runDomainLookup = async (rawDomain: string) => {
    const trimmed = rawDomain.trim().toLowerCase();
    if (!trimmed) return;

    // .dz availability can't be verified online (NIC.DZ has no RDAP/whois) —
    // skip the lookup and point the visitor to the hosting plans instead.
    if (trimmed === ".dz" || trimmed.endsWith(".dz")) {
      setDomainResult(null);
      setDomainError("");
      setDzNotice(true);
      return;
    }

    setDzNotice(false);
    setCheckingDomain(true);
    setDomainError("");
    try {
      const data = await api.checkDomain(trimmed, "dz");
      const typed = data as Record<string, unknown>;
      const primary = typed.primary as DomainItem | undefined;
      const errorMsg = typeof typed.error === 'string' ? typed.error : undefined;
      if (!primary) {
        setDomainResult(null);
        setDomainError(errorMsg || "Invalid domain name.");
      } else {
        setDomainResult({
          queryType: (typeof typed.queryType === 'string' ? typed.queryType : "domain") as "name" | "domain",
          primary,
          alternatives: (typed.alternatives as DomainItem[]) ?? [],
          results: (typed.results as DomainItem[]) ?? [primary, ...((typed.alternatives as DomainItem[]) ?? [])],
        });
      }
    } catch {
      setDomainError("Unable to check domain right now.");
    } finally {
      setCheckingDomain(false);
    }
  };

  const handleDomainSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void runDomainLookup(domainQuery);
  };

  const applyTldChip = (tld: string) => {
    const base =
      domainQuery.trim().replace(/\.[a-z0-9-]+$/i, "") || "myproject";
    const nextDomain = `${base}${tld}`;
    setDomainQuery(nextDomain);
    void runDomainLookup(nextDomain);
  };

  const marqueeItems = [...t.trustItems, ...t.trustItems];

  return (
    <section ref={heroRef} className={styles.hero} id="home">
      {/* GSAP + CSS Kinetic Motion Layer (Zero grid, zero glow) */}
      <div className={styles.motionLayer} aria-hidden="true">
        <div className={styles.scanTrackTop}>
          <div className={styles.scanPulse} />
        </div>
        <div className={styles.scanTrackBottom}>
          <div className={`${styles.scanPulse} ${styles.scanPulseReverse}`} />
        </div>
        <div className={styles.orbitSystem}>
          <div ref={outerRingRef} className={styles.orbitRingOuter}>
            <span className={styles.orbitMarkerRed} />
          </div>
          <div ref={innerRingRef} className={styles.orbitRingInner}>
            <span className={styles.orbitMarkerWhite} />
          </div>
        </div>
      </div>

      <div className={styles.container}>
        <div className={styles.centerStack}>
          {/* Top Eyebrow Line */}
          <p className={styles.eyebrow} data-hero-stagger>
            {t.badge}
          </p>

          {/* Centered Headline */}
          <h1 className={styles.title} data-hero-stagger>
            {t.titlePrefix}
            <span className={styles.titleAccent}>{t.titleAccent}</span>
            {t.titleSuffix}
          </h1>

          {/* Description */}
          <p className={styles.description} data-hero-stagger>
            {t.description}
          </p>

          {/* Service Line Click Bytes (Web Hosting, VPS, Cloud, Domains) */}
          <div
            className={styles.serviceBytesWrap}
            id="hosting-services"
            data-hero-stagger
          >
            <div
              className={styles.serviceBytesGrid}
              role="tablist"
              aria-label="Virtanis Hosting Services"
            >
              {HOSTING_SERVICES.map((service) => {
                const isActive = service.id === activeService.id;
                return (
                  <button
                    key={service.id}
                    type="button"
                    role="tab"
                    id={`service-${service.id}`}
                    aria-selected={isActive}
                    onClick={() => handleSelectService(service.id)}
                    className={`${styles.serviceByteBtn} ${
                      isActive ? styles.serviceByteActive : ""
                    }`}
                  >
                    <span className={styles.serviceByteTitle}>
                      {service.title[locale]}
                    </span>
                    <span className={styles.serviceByteTag}>
                      {service.tag[locale]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div ref={summaryRef} className={styles.serviceSummaryBanner}>
              <p className={styles.serviceSummaryText}>
                {activeService.summary[locale]}
              </p>
              <span className={styles.serviceSummaryTag}>
                {activeService.tag[locale]}
              </span>
            </div>
          </div>

          {/* Centered Domain Search + TLD Click Bytes */}
          <div className={styles.domainBox} id="domains" data-hero-stagger>
            <form className={styles.domainForm} onSubmit={handleDomainSubmit}>
              <div className={styles.domainInputWrap}>
                <Search size={17} className="text-zinc-400 shrink-0" />
                <input
                  type="text"
                  value={domainQuery}
                  onChange={(e) => setDomainQuery(e.target.value)}
                  placeholder={t.domainPlaceholder}
                  aria-label={t.domainPlaceholder}
                  className={styles.domainInput}
                />
              </div>
              <button
                type="submit"
                disabled={checkingDomain}
                className={styles.domainSubmit}
              >
                {checkingDomain ? t.domainChecking : t.domainButton}
              </button>
            </form>

            <div className={styles.tldClickBytes}>
              {DOMAIN_TLDS.map((tld) => (
                <button
                  key={tld}
                  type="button"
                  onClick={() => applyTldChip(tld)}
                  className={styles.tldChip}
                >
                  {tld}
                </button>
              ))}
            </div>

            {domainError && (
              <div className={styles.domainFeedback} role="alert">
                <span className="text-[#ef4444] font-medium">{domainError}</span>
              </div>
            )}

            {dzNotice && (
              <div className={styles.domainFeedback} role="status">
                <div className="flex flex-col gap-0.5 text-left">
                  <strong className="text-white">{t.domainDzTitle}</strong>
                  <span className="text-xs text-zinc-400">
                    {t.domainDzNotice}
                  </span>
                </div>
                <a
                  href="#pricing"
                  className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-bold hover:bg-zinc-200 transition-colors shrink-0"
                >
                  {t.domainDzCta} →
                </a>
              </div>
            )}

            {domainResult && (
              <div className="mt-3 flex flex-col gap-2 text-left">
                {domainResult.queryType === "domain" && (
                  <div
                    role="status"
                    className={`${styles.domainFeedback} ${
                      domainResult.primary.status === "available"
                        ? styles.domainFeedbackAvailable
                        : styles.domainFeedbackTaken
                    }`}
                  >
                    <div className="flex flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-white">
                          {domainResult.primary.domain}
                        </strong>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            domainResult.primary.status === "available"
                              ? "bg-[#22c55e]/20 text-[#4ade80]"
                              : "bg-[#dc2626]/20 text-[#ef4444]"
                          }`}
                        >
                          {domainResult.primary.status === "available"
                            ? t.domainAvailable
                            : domainResult.primary.status === "taken"
                              ? t.domainTaken
                              : t.domainUnknown}
                        </span>
                        {domainResult.primary.status === "available" && (
                          <span className="text-xs font-bold text-white">
                            {formatPriceDzd(domainResult.primary.priceDzd)}{" "}
                            {t.domainPerYear}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-zinc-400">
                        {domainResult.primary.status === "available"
                          ? t.domainFeedback
                          : t.domainTakenHint}
                      </span>
                    </div>

                    {domainResult.primary.status === "available" && (
                      <Link
                        href={`${checkoutHref}?domain=${encodeURIComponent(domainResult.primary.domain)}&service=${activeService.querySlug}`}
                        className="px-3.5 py-1.5 rounded-full bg-[#22c55e] text-black text-xs font-bold hover:bg-[#16a34a] transition-colors shrink-0"
                      >
                        {t.domainReserveCta} →
                      </Link>
                    )}
                  </div>
                )}

                {/* Available Domains List with Annual DZD Prices */}
                {(() => {
                  const availableItems =
                    domainResult.queryType === "name"
                      ? domainResult.results.filter(
                          (item) => item.status === "available"
                        )
                      : domainResult.alternatives.filter(
                          (item) => item.status === "available"
                        );
                  if (availableItems.length === 0) return null;

                  return (
                    <div className={styles.availableListBox}>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                        {t.domainAvailableListTitle}
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {availableItems.map((item) => (
                          <div
                            key={item.domain}
                            className={styles.availableDomainRow}
                          >
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
                              <span className="text-sm font-bold text-white">
                                {item.domain}
                              </span>
                              <span className="text-[11px] font-semibold text-[#4ade80]">
                                {t.domainAvailable}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-xs font-bold text-white">
                                {formatPriceDzd(item.priceDzd)}{" "}
                                {t.domainPerYear}
                              </span>
                              <Link
                                href={`${checkoutHref}?domain=${encodeURIComponent(item.domain)}&service=${activeService.querySlug}`}
                                className="px-3 py-1 rounded-full bg-[#22c55e] text-black text-xs font-bold hover:bg-[#16a34a] transition-colors"
                              >
                                {t.domainReserveCta} →
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* Centered CTAs (Exact Same Primary Button Style as Header) */}
          <div className={styles.actions} data-hero-stagger>
            <Button
              asChild
              className="relative text-sm font-semibold rounded-full h-11 p-1 ps-6 pe-14 group transition-all duration-500 hover:ps-14 hover:pe-6 w-fit overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100"
            >
              <Link href={`${checkoutHref}?service=${activeService.querySlug}`}>
                <span className="relative z-10 transition-all duration-500 font-semibold tracking-tight">
                  {t.primaryCta}
                </span>
                <span className="absolute right-1 w-9 h-9 bg-[#dc2626] text-white rounded-full flex items-center justify-center transition-all duration-500 group-hover:right-[calc(100%-40px)] group-hover:rotate-45">
                  <ArrowUpRight size={18} />
                </span>
              </Link>
            </Button>

            <Button
              asChild
              variant="outline"
              className="h-11 px-7 rounded-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white font-semibold text-sm"
            >
              <a href="#services">{t.secondaryCta}</a>
            </Button>
          </div>
        </div>
      </div>

      {/* Bottom CSS Animated Infrastructure Marquee */}
      <div className={styles.marqueeWrap} aria-label="Platform capabilities">
        <div className={styles.marqueeTrack}>
          {marqueeItems.map((item, idx) => (
            <div key={`${item}-${idx}`} className={styles.marqueeItem}>
              <span className={styles.marqueeDot} aria-hidden="true" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
