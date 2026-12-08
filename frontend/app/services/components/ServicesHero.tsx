"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTranslations, Locale } from "../../data/translations";
import styles from "./ServicesHero.module.css";

interface ServicesHeroProps {
  locale?: Locale;
}

export default function ServicesHero({ locale = "en" }: ServicesHeroProps = {}) {
  const isFr = locale === "fr";
  const t = getTranslations(locale).servicesPage.hero;

  return (
    <section
      className={styles.hero}
      id="services-hero"
      aria-label={isFr ? "Aperçu des Services" : "Services Overview"}
    >
      <div className={styles.heroBg} aria-hidden="true">
        <Image
          src="/services/hero-service.webp"
          alt={
            isFr
              ? "Fond d'architecture des services Virtanis"
              : "Virtanis Services Architecture Background"
          }
          fill
          priority
          sizes="100vw"
          className={styles.heroBgImage}
        />
      </div>

      <div className={styles.heroContainer}>
        <motion.div
          className={styles.heroContent}
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className={styles.eyebrow}>{t.label}</span>

          <h1 className={styles.heroTitle}>
            {t.titlePrefix}
            <br />
            {t.titleAccent}
            {t.titleSuffix}
          </h1>

          <p className={styles.heroDescription}>{t.description}</p>

          <div className={styles.actions}>
            <Button
              asChild
              className="relative text-sm font-semibold rounded-full h-11 p-1 ps-6 pe-14 group transition-all duration-500 hover:ps-14 hover:pe-6 w-fit overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100"
            >
              <a href="#services-grid">
                <span className="relative z-10 font-semibold tracking-tight">
                  {t.exploreBtn}
                </span>
                <span className="absolute right-1 w-9 h-9 bg-[#dc2626] text-white rounded-full flex items-center justify-center transition-all duration-500 group-hover:right-[calc(100%-40px)] group-hover:rotate-45">
                  <ArrowUpRight size={17} />
                </span>
              </a>
            </Button>

            <Link
              href={isFr ? "/fr#contact" : "/contact"}
              className={styles.secondaryButton}
            >
              {t.initiateBtn}
              <ArrowUpRight size={15} />
            </Link>
          </div>

          <motion.div
            className={styles.badges}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.35 }}
          >
            {t.badges.map((badge) => (
              <span key={badge.label} className={styles.badge}>
                <CheckCircle2 size={13} className={styles.badgeIcon} />
                <span>{badge.label}</span>
              </span>
            ))}
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
