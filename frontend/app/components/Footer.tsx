"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { getTranslations, Locale } from "../data/translations";
import siteData from "../data/site.json";
import styles from "./Footer.module.css";

interface FooterProps {
  locale?: Locale;
}

export default function Footer({ locale: propLocale }: FooterProps = {}) {
  const pathname = usePathname();
  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/fr/dashboard") ||
    pathname.startsWith("/admin") ||
    pathname === "/login" ||
    pathname === "/fr/login"
  ) {
    return null;
  }
  const isFr =
    propLocale === "fr" || pathname === "/fr" || pathname.startsWith("/fr/");
  const locale: Locale = propLocale ?? (isFr ? "fr" : "en");
  const dict = getTranslations(locale);
  const t = dict.footer;
  const nav = dict.navbar;
  const homeBase = isFr ? "/fr" : "/";
  const contactHref = isFr ? "/fr/contact" : "/contact";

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

  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        <div className={styles.topGrid}>
          {/* Left Column: Brand + Tagline + Language Switcher */}
          <div className={styles.brandCol}>
            <Link href={homeBase} className={styles.logoArea}>
              <Image
                src="/logo.png"
                alt="Virtanis Logo"
                width={32}
                height={26}
                className="object-contain"
              />
              <span className={styles.logoText}>VIRTANIS</span>
            </Link>

            <p className={styles.tagline}>
              {isFr
                ? "Hébergement Web, Serveurs VPS KVM, Infrastructure Cloud & Ingénierie Digitale."
                : "Web Hosting, KVM VPS Servers, Cloud Infrastructure & Digital Engineering."}
            </p>

            {/* Matching Header Language Switcher */}
            <div
              className="inline-flex items-center bg-white/[0.04] border border-white/15 rounded-full p-1 text-xs font-bold gap-0.5"
              role="group"
              aria-label={nav.switchAria}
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
          </div>

          {/* Right Columns: Structured Links Matching Header */}
          <div className={styles.linksGrid}>
            <div className={styles.linkCol}>
              <span className={styles.colHeading}>{nav.items.hosting}</span>
              <Link href={`${homeBase}#pricing`} className={styles.navLink}>
                {isFr ? "Hébergement Web" : "Web Hosting"}
              </Link>
              <Link href={`${homeBase}#pricing-vps`} className={styles.navLink}>
                {nav.items.vps}
              </Link>
              <Link href={`${homeBase}#domains`} className={styles.navLink}>
                {nav.items.domains}
              </Link>
              <Link href={`${homeBase}#faq`} className={styles.navLink}>
                FAQ
              </Link>
            </div>

            <div className={styles.linkCol}>
              <span className={styles.colHeading}>{nav.items.agency}</span>
              <Link
                href={isFr ? "/fr/services" : "/services"}
                className={styles.navLink}
              >
                {nav.agencyMenu.services}
              </Link>
              <Link
                href={isFr ? "/fr/projects" : "/projects"}
                className={styles.navLink}
              >
                {nav.agencyMenu.projects}
              </Link>
              <Link
                href={isFr ? "/fr/skills" : "/skills"}
                className={styles.navLink}
              >
                {nav.agencyMenu.skills}
              </Link>
              <Link
                href={isFr ? "/fr/about" : "/about"}
                className={styles.navLink}
              >
                {nav.agencyMenu.about}
              </Link>
            </div>

            <div className={styles.linkCol}>
              <span className={styles.colHeading}>{nav.items.support}</span>
              <Link
                href={isFr ? "/fr/login" : "/login"}
                className={styles.navLink}
              >
                {nav.loginCta}
              </Link>
              <Link href={contactHref} className={styles.navLink}>
                {isFr ? "Contacter le Support" : "Contact Support"}
              </Link>
              <Link
                href={isFr ? "/fr/status" : "/status"}
                className={styles.navLink}
              >
                {isFr ? "État des Services" : "System Status"}
              </Link>
              <Link
                href={isFr ? "/fr/legal" : "/legal"}
                className={styles.navLink}
              >
                {isFr ? "Mentions Légales & CGV" : "Legal & Policies"}
              </Link>
              <a
                href={`mailto:${siteData.contact.email}`}
                className={styles.navLink}
              >
                {siteData.contact.email}
              </a>
              <a
                href={`tel:${siteData.contact.phone.replace(/\s+/g, "")}`}
                className={styles.navLink}
              >
                {siteData.contact.phone}
              </a>
            </div>
          </div>
        </div>

        <div className={styles.bottomBar}>
          <span className={styles.copyright} suppressHydrationWarning>
            &copy; {new Date().getFullYear()} Virtanis. {t.rightsReserved}
          </span>
          <span className={styles.metaNote}>
            {isFr
              ? "Facturation DZD • Disponibilité 99,9% SLA"
              : "DZD Billing • 99.9% Uptime SLA"}
          </span>
        </div>
      </div>
    </footer>
  );
}
