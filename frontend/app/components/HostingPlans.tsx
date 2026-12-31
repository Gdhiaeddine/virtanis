"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ArrowUpRight, Check, ChevronDown, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTranslations, Locale } from "../data/translations";
import { formatPriceDzd } from "../data/hosting-plans";
import { useHostingCatalog } from "@/lib/use-hosting-catalog";
import styles from "./HostingPlans.module.css";

interface HostingPlansProps {
  locale?: Locale;
}

type PlanCategory = "web" | "vps";

export default function HostingPlans({ locale = "en" }: HostingPlansProps) {
  const t = getTranslations(locale).hostingPlans;
  const { plans, vpsPlans } = useHostingCatalog();
  const isFr = locale === "fr";
  const contactHref = isFr ? "/fr/checkout" : "/checkout";

  const [category, setCategory] = useState<PlanCategory>("web");
  const [showMatrix, setShowMatrix] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const didMountRef = useRef(false);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (
      !gridRef.current ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    gsap.fromTo(
      gridRef.current.children,
      { y: 18, scale: 0.97, opacity: 0 },
      {
        y: 0,
        scale: 1,
        opacity: 1,
        duration: 0.45,
        stagger: 0.06,
        ease: "power3.out",
        clearProps: "transform",
      }
    );
  }, [category]);

  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash;
      if (hash === "#pricing-vps" || hash === "#vps-plans") {
        setCategory("vps");
        document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" });
      } else if (hash === "#pricing" || hash === "#pricing-web") {
        setCategory("web");
      }
    };

    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  return (
    <section className={styles.section} id="pricing">
      <div className={styles.container}>
        {/* Header */}
        <div className={styles.header}>
          <span className={styles.sectionLabel}>{t.sectionLabel}</span>
          <h2 className={styles.title}>
            {t.titlePrefix}
            <span className={styles.titleAccent}>{t.titleAccent}</span>
            {t.titleSuffix}
          </h2>
          <p className={styles.description}>{t.description}</p>

          {/* Interactive Web Hosting / KVM VPS Switcher */}
          <div className={styles.switcherWrap}>
            <div
              className={styles.switcher}
              role="tablist"
              aria-label="Package category"
            >
              <button
                type="button"
                role="tab"
                aria-selected={category === "web"}
                onClick={() => setCategory("web")}
                className={`${styles.switchBtn} ${
                  category === "web" ? styles.switchBtnActive : ""
                }`}
              >
                {t.tabs.web}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={category === "vps"}
                onClick={() => setCategory("vps")}
                className={`${styles.switchBtn} ${
                  category === "vps" ? styles.switchBtnActive : ""
                }`}
              >
                {t.tabs.vps}
              </button>
            </div>
          </div>
        </div>

        {/* 4-Tier Package Grid (Web Hosting OR KVM VPS) */}
        {category === "web" ? (
          <div ref={gridRef} className={styles.grid}>
            {plans.map((plan) => (
              <div
                key={plan.id}
                id={`plan-${plan.id}`}
                className={`${styles.card} ${
                  plan.popular ? styles.cardPopular : ""
                }`}
              >
                <div className={styles.cardTop}>
                  <div className={styles.cardHeaderRow}>
                    <h3 className={styles.planName}>{plan.name}</h3>
                    {plan.badge && (
                      <span
                        className={
                          plan.popular ? styles.badgePopular : styles.badgeAlt
                        }
                      >
                        {plan.badge[locale]}
                      </span>
                    )}
                  </div>

                  <p className={styles.audience}>{plan.audience[locale]}</p>
                  {plan.comparisonNote?.[locale] && (
                    <p className={styles.comparisonNote}>
                      {plan.comparisonNote[locale]}
                    </p>
                  )}

                  <div className={styles.priceRow}>
                    {typeof plan.originalPriceDzd === "number" &&
                      plan.originalPriceDzd > plan.priceDzd && (
                        <span
                          style={{
                            textDecoration: "line-through",
                            opacity: 0.55,
                            marginRight: 8,
                            fontSize: "0.7em",
                          }}
                        >
                          {formatPriceDzd(plan.originalPriceDzd)}
                        </span>
                      )}
                    <span className={styles.priceValue}>
                      {formatPriceDzd(plan.priceDzd)}
                    </span>
                    <span className={styles.pricePeriod}>{t.perYear}</span>
                  </div>

                  <ul className={styles.specList}>
                    <li className={styles.specItem}>
                      <Check size={15} className="text-[#ef4444] shrink-0" />
                      <span>
                        <strong>{plan.specs.diskGb} GB</strong> {t.specs.disk}
                      </span>
                    </li>
                    <li className={styles.specItem}>
                      <Check size={15} className="text-[#ef4444] shrink-0" />
                      <span>
                        <strong>{plan.specs.mailboxes}</strong>{" "}
                        {t.specs.mailboxes}
                      </span>
                    </li>
                    <li className={styles.specItem}>
                      <Check size={15} className="text-[#ef4444] shrink-0" />
                      <span>
                        <strong>{plan.specs.databases}</strong>{" "}
                        {t.specs.databases}
                      </span>
                    </li>
                    <li className={styles.specItem}>
                      <Check size={15} className="text-[#ef4444] shrink-0" />
                      <span>
                        <strong>{plan.specs.subdomains}</strong>{" "}
                        {t.specs.subdomains}
                      </span>
                    </li>
                    <li className={styles.specItem}>
                      <Check size={15} className="text-[#ef4444] shrink-0" />
                      <span>
                        <strong>
                          {plan.specs.inodes.toLocaleString("en-US")}
                        </strong>{" "}
                        {t.specs.inodes}
                      </span>
                    </li>
                    <li className={styles.specItem}>
                      <Check size={15} className="text-[#ef4444] shrink-0" />
                      <span>
                        {t.specs.php}: <strong>{t.specs.enabled}</strong>
                      </span>
                    </li>
                    <li
                      className={
                        plan.specs.nodejs
                          ? styles.specItem
                          : styles.specItemDisabled
                      }
                    >
                      {plan.specs.nodejs ? (
                        <Check size={15} className="text-[#ef4444] shrink-0" />
                      ) : (
                        <Minus size={15} className="text-zinc-600 shrink-0" />
                      )}
                      <span>
                        {t.specs.nodejs}:{" "}
                        <strong>
                          {plan.specs.nodejs
                            ? t.specs.enabled
                            : t.specs.disabled}
                        </strong>
                      </span>
                    </li>
                    <li
                      className={
                        plan.specs.redis
                          ? styles.specItem
                          : styles.specItemDisabled
                      }
                    >
                      {plan.specs.redis ? (
                        <Check size={15} className="text-[#ef4444] shrink-0" />
                      ) : (
                        <Minus size={15} className="text-zinc-600 shrink-0" />
                      )}
                      <span>
                        {t.specs.redis}:{" "}
                        <strong>
                          {plan.specs.redis
                            ? t.specs.enabled
                            : t.specs.disabled}
                        </strong>
                      </span>
                    </li>
                    <li
                      className={
                        plan.specs.ssl
                          ? styles.specItem
                          : styles.specItemDisabled
                      }
                    >
                      {plan.specs.ssl ? (
                        <Check size={15} className="text-[#ef4444] shrink-0" />
                      ) : (
                        <Minus size={15} className="text-zinc-600 shrink-0" />
                      )}
                      <span>
                        {t.specs.ssl}:{" "}
                        <strong>
                          {plan.specs.ssl
                            ? t.specs.included
                            : t.specs.disabled}
                        </strong>
                      </span>
                    </li>
                    <li
                      className={
                        plan.specs.backups
                          ? styles.specItem
                          : styles.specItemDisabled
                      }
                    >
                      {plan.specs.backups ? (
                        <Check size={15} className="text-[#ef4444] shrink-0" />
                      ) : (
                        <Minus size={15} className="text-zinc-600 shrink-0" />
                      )}
                      <span>
                        {t.specs.backups}:{" "}
                        <strong>
                          {plan.specs.backups
                            ? t.specs.included
                            : t.specs.disabled}
                        </strong>
                      </span>
                    </li>
                  </ul>
                </div>

                <div className={styles.cardAction}>
                  {plan.popular ? (
                    <Button
                      asChild
                      className="relative text-sm font-semibold rounded-full h-11 p-1 ps-6 pe-14 group transition-all duration-500 hover:ps-14 hover:pe-6 w-full justify-between overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100"
                    >
                      <Link href={`${contactHref}?plan=${plan.id}`}>
                        <span className="relative z-10 transition-all duration-500 font-semibold tracking-tight">
                          {t.chooseCta} {plan.name}
                        </span>
                        <span className="absolute right-1 w-9 h-9 bg-[#dc2626] text-white rounded-full flex items-center justify-center transition-all duration-500 group-hover:right-[calc(100%-40px)] group-hover:rotate-45">
                          <ArrowUpRight size={18} />
                        </span>
                      </Link>
                    </Button>
                  ) : (
                    <Link
                      href={`${contactHref}?plan=${plan.id}`}
                      className={styles.secondaryPlanBtn}
                    >
                      {t.chooseCta} {plan.name}
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div ref={gridRef} className={styles.grid}>
            {vpsPlans.map((vps) => (
              <div
                key={vps.id}
                id={`plan-${vps.id}`}
                className={`${styles.card} ${
                  vps.popular ? styles.cardPopular : ""
                }`}
              >
                <div className={styles.cardTop}>
                  <div className={styles.cardHeaderRow}>
                    <h3 className={styles.planName}>{vps.name}</h3>
                    {vps.badge && (
                      <span
                        className={
                          vps.popular ? styles.badgePopular : styles.badgeAlt
                        }
                      >
                        {vps.badge[locale]}
                      </span>
                    )}
                  </div>

                  <p className={styles.audience}>{vps.audience[locale]}</p>

                  <div className={styles.priceRow}>
                    <span className={styles.priceValue}>
                      {formatPriceDzd(vps.priceDzd)}
                    </span>
                    <span className={styles.pricePeriod}>{t.perMonth}</span>
                  </div>

                  <ul className={styles.specList}>
                    <li className={styles.specItem}>
                      <Check size={15} className="text-[#ef4444] shrink-0" />
                      <span>
                        <strong>{vps.specs.vcpu}</strong> {t.vpsSpecs.vcpu}
                      </span>
                    </li>
                    <li className={styles.specItem}>
                      <Check size={15} className="text-[#ef4444] shrink-0" />
                      <span>
                        <strong>{vps.specs.ramGb} GB</strong> {t.vpsSpecs.ram}
                      </span>
                    </li>
                    <li className={styles.specItem}>
                      <Check size={15} className="text-[#ef4444] shrink-0" />
                      <span>
                        <strong>{vps.specs.nvmeGb} GB</strong> {t.vpsSpecs.nvme}
                      </span>
                    </li>
                    <li className={styles.specItem}>
                      <Check size={15} className="text-[#ef4444] shrink-0" />
                      <span>
                        <strong>{vps.specs.bandwidthTb} TB</strong>{" "}
                        {t.vpsSpecs.bandwidth}
                      </span>
                    </li>
                    <li className={styles.specItem}>
                      <Check size={15} className="text-[#ef4444] shrink-0" />
                      <span>{t.vpsSpecs.rootAccess}</span>
                    </li>
                    <li className={styles.specItem}>
                      <Check size={15} className="text-[#ef4444] shrink-0" />
                      <span>{t.vpsSpecs.dedicatedIp}</span>
                    </li>
                    <li className={styles.specItem}>
                      <Check size={15} className="text-[#ef4444] shrink-0" />
                      <span>{t.vpsSpecs.osChoice}</span>
                    </li>
                  </ul>
                </div>

                <div className={styles.cardAction}>
                  {vps.popular ? (
                    <Button
                      asChild
                      className="relative text-sm font-semibold rounded-full h-11 p-1 ps-6 pe-14 group transition-all duration-500 hover:ps-14 hover:pe-6 w-full justify-between overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100"
                    >
                      <Link href={`${contactHref}?plan=${vps.id}`}>
                        <span className="relative z-10 transition-all duration-500 font-semibold tracking-tight">
                          {t.chooseCta} {vps.name}
                        </span>
                        <span className="absolute right-1 w-9 h-9 bg-[#dc2626] text-white rounded-full flex items-center justify-center transition-all duration-500 group-hover:right-[calc(100%-40px)] group-hover:rotate-45">
                          <ArrowUpRight size={18} />
                        </span>
                      </Link>
                    </Button>
                  ) : (
                    <Link
                      href={`${contactHref}?plan=${vps.id}`}
                      className={styles.secondaryPlanBtn}
                    >
                      {t.chooseCta} {vps.name}
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Bottom Bar: Quick Switch Callout + Matrix Toggle */}
        <div className={styles.bottomBar}>
          <div className={styles.vpsCallout}>
            <span>
              {category === "web" ? t.vpsCallout.textWeb : t.vpsCallout.textVps}
            </span>
            <button
              type="button"
              onClick={() => setCategory(category === "web" ? "vps" : "web")}
              className={`${styles.vpsLink} bg-transparent border-0 cursor-pointer p-0`}
            >
              {category === "web" ? t.vpsCallout.ctaWeb : t.vpsCallout.ctaVps} →
            </button>
          </div>

          <button
            type="button"
            aria-expanded={showMatrix}
            onClick={() => setShowMatrix((prev) => !prev)}
            className={styles.matrixToggleBtn}
          >
            <span>
              {showMatrix ? t.matrix.toggleHide : t.matrix.toggleShow}
            </span>
            <ChevronDown
              size={15}
              className={`transition-transform duration-200 ${
                showMatrix ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>

        {/* Full Comparison Matrix (Dynamic for Web Hosting OR KVM VPS) */}
        {showMatrix && category === "web" && (
          <div className={styles.matrixWrap}>
            <table className={styles.matrixTable} aria-label={t.matrix.title}>
              <thead>
                <tr>
                  <th>{t.matrix.featureHeader}</th>
                  {plans.map((plan) => (
                    <th
                      key={plan.id}
                      className={plan.popular ? styles.matrixPopularCol : ""}
                    >
                      {plan.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className={styles.matrixFeatureCol}>
                    {t.matrix.priceRow}
                  </td>
                  {plans.map((plan) => (
                    <td
                      key={plan.id}
                      className={plan.popular ? styles.matrixPopularCol : ""}
                    >
                      <strong className="text-white">
                        {formatPriceDzd(plan.priceDzd)} {t.perYear}
                      </strong>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>{t.specs.disk}</td>
                  {plans.map((plan) => (
                    <td
                      key={plan.id}
                      className={plan.popular ? styles.matrixPopularCol : ""}
                    >
                      {plan.specs.diskGb} GB
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>
                    {t.specs.mailboxes}
                  </td>
                  {plans.map((plan) => (
                    <td
                      key={plan.id}
                      className={plan.popular ? styles.matrixPopularCol : ""}
                    >
                      {plan.specs.mailboxes}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>
                    {t.specs.databases}
                  </td>
                  {plans.map((plan) => (
                    <td
                      key={plan.id}
                      className={plan.popular ? styles.matrixPopularCol : ""}
                    >
                      {plan.specs.databases}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>
                    {t.specs.subdomains}
                  </td>
                  {plans.map((plan) => (
                    <td
                      key={plan.id}
                      className={plan.popular ? styles.matrixPopularCol : ""}
                    >
                      {plan.specs.subdomains}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>{t.specs.inodes}</td>
                  {plans.map((plan) => (
                    <td
                      key={plan.id}
                      className={plan.popular ? styles.matrixPopularCol : ""}
                    >
                      {plan.specs.inodes.toLocaleString("en-US")}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>{t.specs.php}</td>
                  {plans.map((plan) => (
                    <td
                      key={plan.id}
                      className={plan.popular ? styles.matrixPopularCol : ""}
                    >
                      <span className="inline-flex items-center gap-1.5 text-white">
                        <Check size={14} className="text-[#ef4444]" />
                        {t.specs.enabled}
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>{t.specs.nodejs}</td>
                  {plans.map((plan) => (
                    <td
                      key={plan.id}
                      className={plan.popular ? styles.matrixPopularCol : ""}
                    >
                      {plan.specs.nodejs ? (
                        <span className="inline-flex items-center gap-1.5 text-white">
                          <Check size={14} className="text-[#ef4444]" />
                          {t.specs.enabled}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-zinc-500">
                          <Minus size={14} />
                          {t.specs.disabled}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>{t.specs.redis}</td>
                  {plans.map((plan) => (
                    <td
                      key={plan.id}
                      className={plan.popular ? styles.matrixPopularCol : ""}
                    >
                      {plan.specs.redis ? (
                        <span className="inline-flex items-center gap-1.5 text-white">
                          <Check size={14} className="text-[#ef4444]" />
                          {t.specs.enabled}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-zinc-500">
                          <Minus size={14} />
                          {t.specs.disabled}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>{t.specs.ssl}</td>
                  {plans.map((plan) => (
                    <td
                      key={plan.id}
                      className={plan.popular ? styles.matrixPopularCol : ""}
                    >
                      {plan.specs.ssl ? (
                        <span className="inline-flex items-center gap-1.5 text-white">
                          <Check size={14} className="text-[#ef4444]" />
                          {t.specs.included}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-zinc-500">
                          <Minus size={14} />
                          {t.specs.disabled}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>{t.specs.backups}</td>
                  {plans.map((plan) => (
                    <td
                      key={plan.id}
                      className={plan.popular ? styles.matrixPopularCol : ""}
                    >
                      {plan.specs.backups ? (
                        <span className="inline-flex items-center gap-1.5 text-white">
                          <Check size={14} className="text-[#ef4444]" />
                          {t.specs.included}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-zinc-500">
                          <Minus size={14} />
                          {t.specs.disabled}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {showMatrix && category === "vps" && (
          <div className={styles.matrixWrap}>
            <table className={styles.matrixTable} aria-label={t.matrix.title}>
              <thead>
                <tr>
                  <th>{t.matrix.featureHeader}</th>
                  {vpsPlans.map((vps) => (
                    <th
                      key={vps.id}
                      className={vps.popular ? styles.matrixPopularCol : ""}
                    >
                      {vps.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className={styles.matrixFeatureCol}>
                    {t.matrix.monthlyPriceRow}
                  </td>
                  {vpsPlans.map((vps) => (
                    <td
                      key={vps.id}
                      className={vps.popular ? styles.matrixPopularCol : ""}
                    >
                      <strong className="text-white">
                        {formatPriceDzd(vps.priceDzd)} {t.perMonth}
                      </strong>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>
                    {t.vpsSpecs.vcpu}
                  </td>
                  {vpsPlans.map((vps) => (
                    <td
                      key={vps.id}
                      className={vps.popular ? styles.matrixPopularCol : ""}
                    >
                      {vps.specs.vcpu} vCPU
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>{t.vpsSpecs.ram}</td>
                  {vpsPlans.map((vps) => (
                    <td
                      key={vps.id}
                      className={vps.popular ? styles.matrixPopularCol : ""}
                    >
                      {vps.specs.ramGb} GB
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>
                    {t.vpsSpecs.nvme}
                  </td>
                  {vpsPlans.map((vps) => (
                    <td
                      key={vps.id}
                      className={vps.popular ? styles.matrixPopularCol : ""}
                    >
                      {vps.specs.nvmeGb} GB
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>
                    {t.vpsSpecs.bandwidth}
                  </td>
                  {vpsPlans.map((vps) => (
                    <td
                      key={vps.id}
                      className={vps.popular ? styles.matrixPopularCol : ""}
                    >
                      {vps.specs.bandwidthTb} TB
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>
                    {t.vpsSpecs.rootAccess}
                  </td>
                  {vpsPlans.map((vps) => (
                    <td
                      key={vps.id}
                      className={vps.popular ? styles.matrixPopularCol : ""}
                    >
                      <span className="inline-flex items-center gap-1.5 text-white">
                        <Check size={14} className="text-[#ef4444]" />
                        {t.specs.included}
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>
                    {t.vpsSpecs.dedicatedIp}
                  </td>
                  {vpsPlans.map((vps) => (
                    <td
                      key={vps.id}
                      className={vps.popular ? styles.matrixPopularCol : ""}
                    >
                      <span className="inline-flex items-center gap-1.5 text-white">
                        <Check size={14} className="text-[#ef4444]" />
                        {t.specs.included}
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className={styles.matrixFeatureCol}>
                    {t.vpsSpecs.ddos}
                  </td>
                  {vpsPlans.map((vps) => (
                    <td
                      key={vps.id}
                      className={vps.popular ? styles.matrixPopularCol : ""}
                    >
                      <span className="inline-flex items-center gap-1.5 text-white">
                        <Check size={14} className="text-[#ef4444]" />
                        {t.specs.included}
                      </span>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
