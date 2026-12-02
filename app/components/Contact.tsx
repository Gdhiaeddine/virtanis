"use client";

import Link from "next/link";
import { ArrowUpRight, Mail, MapPin, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTranslations, Locale } from "../data/translations";
import siteData from "../data/site.json";
import styles from "./Contact.module.css";

interface ContactProps {
  locale?: Locale;
}

export default function Contact({ locale = "en" }: ContactProps) {
  const isFr = locale === "fr";
  const t = getTranslations(locale).contact;
  const contactHref = isFr ? "/fr/contact" : "/contact";
  const pricingHref = isFr ? "/fr#pricing" : "/#pricing";

  return (
    <section className={styles.section} id="contact">
      <div className={styles.container}>
        <div className={styles.ctaCard}>
          <span className={styles.sectionLabel}>{t.sectionLabel}</span>
          <h2 className={styles.title}>{t.mainTitle}</h2>
          <p className={styles.description}>{t.description}</p>

          <div className={styles.infoPills}>
            <a
              href={`mailto:${siteData.contact.email}`}
              className={styles.infoPill}
            >
              <Mail size={14} className="text-[#ef4444]" />
              <span>{siteData.contact.email}</span>
            </a>
            <a
              href={`tel:${siteData.contact.phone.replace(/\s+/g, "")}`}
              className={styles.infoPill}
            >
              <Phone size={14} className="text-[#ef4444]" />
              <span>{siteData.contact.phone}</span>
            </a>
            <span className={styles.infoPill}>
              <MapPin size={14} className="text-[#ef4444]" />
              <span>{t.locationValue}</span>
            </span>
          </div>

          <div className={styles.actions}>
            <Button
              asChild
              className="relative text-sm font-semibold rounded-full h-11 p-1 ps-6 pe-14 group transition-all duration-500 hover:ps-14 hover:pe-6 w-fit overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100"
            >
              <Link href={contactHref}>
                <span className="relative z-10 transition-all duration-500 font-semibold tracking-tight">
                  {isFr ? "Aller à la Page Contact" : "Contact Our Team"}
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
              <Link href={pricingHref}>
                {isFr ? "Voir les Offres" : "Explore Hosting Plans"}
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
