"use client";

import Link from "next/link";
import {
  ArrowRight,
  Cloud,
  Code2,
  Cpu,
  Globe,
  HardDrive,
  Server,
} from "lucide-react";
import { getTranslations, Locale } from "../data/translations";
import styles from "./Skills.module.css";

interface ServiceCardItem {
  id: number;
  slug: string;
  technologies: string[];
  icon: "web" | "vps" | "domains" | "cloud" | "dev" | "ai";
  hrefEn: string;
  hrefFr: string;
}

const SERVICES_LIST: ServiceCardItem[] = [
  {
    id: 0,
    slug: "web-hosting",
    technologies: ["PHP", "Node.js", "Redis", "NVMe SSD", "Free SSL"],
    icon: "web",
    hrefEn: "/services/web-hosting",
    hrefFr: "/fr/services/web-hosting",
  },
  {
    id: 1,
    slug: "vps-hosting",
    technologies: ["KVM", "Root SSH", "Dedicated IPv4", "NVMe", "Ubuntu / Debian"],
    icon: "vps",
    hrefEn: "/services/vps-hosting",
    hrefFr: "/fr/services/vps-hosting",
  },
  {
    id: 2,
    slug: "domains-email",
    technologies: [".com / .net", ".org", "DNS Management", "Mailboxes"],
    icon: "domains",
    hrefEn: "/services/domains-email",
    hrefFr: "/fr/services/domains-email",
  },
  {
    id: 3,
    slug: "cloud-devops",
    technologies: ["Docker", "CI/CD", "Linux", "Monitoring", "99.9% SLA"],
    icon: "cloud",
    hrefEn: "/services/cloud-devops",
    hrefFr: "/fr/services/cloud-devops",
  },
  {
    id: 4,
    slug: "web-development",
    technologies: ["Next.js", "React", "TypeScript", "Node.js", "APIs"],
    icon: "dev",
    hrefEn: "/services/web-development",
    hrefFr: "/fr/services/web-development",
  },
  {
    id: 5,
    slug: "ai-ml",
    technologies: ["Python", "FastAPI", "LLM Agents", "Flutter", "Automation"],
    icon: "ai",
    hrefEn: "/services/ai-ml",
    hrefFr: "/fr/services/ai-ml",
  },
];

const ICON_MAP = {
  web: HardDrive,
  vps: Server,
  domains: Globe,
  cloud: Cloud,
  dev: Code2,
  ai: Cpu,
};

interface SkillsProps {
  locale?: Locale;
}

export default function Skills({ locale = "en" }: SkillsProps) {
  const isFr = locale === "fr";
  const t = getTranslations(locale).skills;

  return (
    <section className={styles.section} id="services">
      <span id="skills" aria-hidden="true" className="sr-only" />
      <div className={styles.container}>
        <div className={styles.header}>
          <span className={styles.sectionLabel}>{t.sectionLabel}</span>
          <h2 className={styles.mainTitle}>{t.mainTitle}</h2>
          <p className={styles.description}>{t.description}</p>
        </div>

        <div className={styles.grid}>
          {SERVICES_LIST.map((service) => {
            const IconComponent = ICON_MAP[service.icon];
            const copy = t.solutions[service.slug];
            const href = isFr ? service.hrefFr : service.hrefEn;

            return (
              <div key={service.id} className={styles.card}>
                <div className={styles.cardTop}>
                  <div className={styles.iconBox}>
                    <IconComponent size={22} className="text-[#ef4444]" />
                  </div>
                  <h3 className={styles.cardTitle}>
                    {copy?.title ?? service.slug}
                  </h3>
                  <p className={styles.cardDescription}>
                    {copy?.description ?? ""}
                  </p>
                  <div className={styles.techTags}>
                    {service.technologies.map((tech) => (
                      <span key={tech} className={styles.techTag}>
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>

                <div className={styles.cardFooter}>
                  <Link href={href} className={styles.exploreLink}>
                    <span>{t.exploreSolution}</span>
                    <ArrowRight size={15} className={styles.exploreArrow} />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
