"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Check, CheckCircle2 } from "lucide-react";
import * as Icons from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ServiceDetail } from "./data";
import PageCTA from "../../components/PageCTA";
import styles from "./ServiceDetailContent.module.css";

interface IconProps {
  size?: number;
  className?: string;
}

function ServiceIcon({ name, size = 20, className }: IconProps & { name: string }) {
  const Icon = (Icons as unknown as Record<string, React.ComponentType<IconProps>>)[
    name
  ];
  const Fallback = Icons.CircleDot;
  const Component = Icon ?? Fallback;
  return <Component size={size} className={className} />;
}

function renderTitle(title: string): React.ReactNode {
  const lines = title.split(/\n|<br\s*\/?>/);
  return (
    <>
      {lines.map((line, idx) => (
        <span key={idx}>
          {line}
          {idx < lines.length - 1 && <br />}
        </span>
      ))}
    </>
  );
}

export default function ServiceDetailContent({
  service,
  locale = "en",
}: {
  service: ServiceDetail;
  locale?: "en" | "fr";
}) {
  const isFr = locale === "fr";

  return (
    <main className={styles.page}>
      {/* Hero Section */}
      <section className={styles.hero} aria-labelledby="service-title">
        {service.heroImage && (
          <div className={styles.heroBg} aria-hidden="true">
            <Image
              src={service.heroImage.src}
              alt={service.heroImage.alt}
              fill
              priority
              sizes="100vw"
              className={styles.heroBgImage}
            />
          </div>
        )}

        <div className={styles.heroContainer}>
          <nav
            className={styles.breadcrumb}
            aria-label={isFr ? "Fil d'Ariane" : "Breadcrumb"}
          >
            <Link href={isFr ? "/fr" : "/"}>{isFr ? "Accueil" : "Home"}</Link>
            <span>/</span>
            <Link href={isFr ? "/fr/services" : "/services"}>Services</Link>
            <span>/</span>
            <span aria-current="page">{service.title}</span>
          </nav>

          <div className={styles.heroContent}>
            <span className={styles.eyebrow}>
              {isFr ? "SPÉCIFICATION DU SERVICE" : "SERVICE SPECIFICATION"}
            </span>

            <h1 id="service-title" className={styles.heroTitle}>
              {renderTitle(service.heroTitle)}
            </h1>

            <p className={styles.heroDescription}>{service.heroDescription}</p>

            <div className={styles.actions}>
              <Button
                asChild
                className="relative text-sm font-semibold rounded-full h-11 p-1 ps-6 pe-14 group transition-all duration-500 hover:ps-14 hover:pe-6 w-fit overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100"
              >
                <Link href={isFr ? "/fr/contact" : "/contact"}>
                  <span className="relative z-10 font-semibold tracking-tight">
                    {isFr ? "Lancer un Projet" : "Initiate Project"}
                  </span>
                  <span className="absolute right-1 w-9 h-9 bg-[#dc2626] text-white rounded-full flex items-center justify-center transition-all duration-500 group-hover:right-[calc(100%-40px)] group-hover:rotate-45">
                    <ArrowUpRight size={17} />
                  </span>
                </Link>
              </Button>

              <Link
                href={isFr ? "/fr/projects" : "/projects"}
                className={styles.secondaryButton}
              >
                {isFr ? "Découvrir les Projets" : "Explore Deployments"}
                <ArrowUpRight size={15} />
              </Link>
            </div>

            <div className={styles.badges}>
              {service.badges.map((badge) => (
                <span key={badge} className={styles.badge}>
                  <CheckCircle2 size={13} className={styles.badgeIcon} />
                  <span>{badge}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className={styles.container}>
        {/* Performance Statistics */}
        <section
          className={styles.statsSection}
          aria-label={isFr ? `Statistiques de ${service.title}` : `${service.title} statistics`}
        >
          <div className={styles.statsGrid}>
            {service.stats.map((stat) => (
              <div key={stat.label} className={styles.statItem}>
                <div className={styles.statIcon}>
                  <ServiceIcon name={stat.iconName} size={18} />
                </div>
                <strong className={styles.statValue}>{stat.value}</strong>
                <span className={styles.statLabel}>{stat.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Core Capabilities */}
        <section
          className={styles.sectionBox}
          id="capabilities"
          aria-labelledby="details-title"
        >
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>
              {isFr ? "CAPACITÉS" : "CAPABILITIES"}
            </span>
            <h2 id="details-title" className={styles.sectionTitle}>
              {service.detailTitle}
            </h2>
            <p className={styles.sectionDescription}>{service.detailDescription}</p>
          </div>

          <div className={styles.serviceGrid}>
            {service.serviceCards.map((card) => (
              <article key={card.title} className={styles.serviceCard}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardIcon}>
                    <ServiceIcon name={card.iconName} size={20} />
                  </div>
                  <h3 className={styles.cardTitle}>{card.title}</h3>
                </div>
                <p className={styles.cardDescription}>{card.description}</p>
                <div className={styles.checklistLabel}>
                  {isFr ? "LIVRABLES CLÉS" : "KEY DELIVERABLES"}
                </div>
                <ul className={styles.checklist}>
                  {card.checklist.map((item) => (
                    <li key={item} className={styles.checkItem}>
                      <span className={styles.checkIcon}>
                        <Check size={12} />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        {/* Tech Stack Matrix */}
        <section
          className={styles.sectionBox}
          id="tech-stack"
          aria-labelledby="tech-title"
        >
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>
              {isFr ? "STACK TECHNIQUE" : "TECH STACK"}
            </span>
            <h2 id="tech-title" className={styles.sectionTitle}>
              {isFr
                ? "Conçu Selon Les Meilleurs Standards Technologiques"
                : "Engineered With Modern Industry Standards"}
            </h2>
            <p className={styles.sectionDescription}>
              {isFr
                ? "Nous nous appuyons sur des frameworks modernes, des architectures cloud pérennes et des outils éprouvés pour garantir des performances optimales."
                : "We leverage modern frameworks, cloud architectures, and specialized toolsets to guarantee optimal performance."}
            </p>
          </div>

          <div className={styles.techGrid}>
            {service.technologies.map((tech) => (
              <article key={tech.name} className={styles.techCard}>
                <div className={styles.techIconWrap}>
                  <ServiceIcon name={tech.iconName} size={22} />
                </div>
                <h3 className={styles.techName}>{tech.name}</h3>
              </article>
            ))}
          </div>
        </section>

        {/* Process Timeline */}
        <section
          className={styles.sectionBox}
          id="process"
          aria-labelledby="process-title"
        >
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>
              {isFr ? "CADRE D'EXÉCUTION" : "EXECUTION PROCESS"}
            </span>
            <h2 id="process-title" className={styles.sectionTitle}>
              {isFr
                ? "Un Cadre De Livraison Méthodique En 5 Étapes"
                : "A Systematic 5-Stage Delivery Framework"}
            </h2>
            <p className={styles.sectionDescription}>
              {isFr
                ? "Conçu pour éliminer les frictions, assurer une cadence prévisible et garantir une transparence totale lors des déploiements."
                : "Designed for zero friction, predictable development velocity, and continuous deployment transparency."}
            </p>
          </div>

          <div className={styles.timeline}>
            {service.process.map((step) => (
              <article key={step.step} className={styles.processCard}>
                <div className={styles.processTop}>
                  <span className={styles.stepNum}>{step.step}</span>
                  <div className={styles.processIcon}>
                    <ServiceIcon name={step.iconName} size={18} />
                  </div>
                </div>
                <h3 className={styles.processTitle}>{step.title}</h3>
                <p className={styles.processDesc}>{step.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Why Virtanis / Strategic Advantage */}
        <section
          className={styles.sectionBox}
          id="why-virtanis"
          aria-labelledby="why-title"
        >
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>
              {isFr ? "AVANTAGE STRATÉGIQUE" : "STRATEGIC ADVANTAGE"}
            </span>
            <h2 id="why-title" className={styles.sectionTitle}>
              {service.whyTitle}
            </h2>
            <p className={styles.sectionDescription}>
              {isFr
                ? "Ce qui distingue notre ingénierie logicielle et notre accompagnement dans le paysage numérique contemporain."
                : "What sets our digital architecture and software delivery apart in today's competitive landscape."}
            </p>
          </div>

          <div className={styles.whyGrid}>
            {service.whyCards.map((card) => (
              <article key={card.title} className={styles.whyCard}>
                <div className={styles.whyTop}>
                  <div className={styles.whyIcon}>
                    <ServiceIcon name={card.iconName} size={18} />
                  </div>
                  <h3 className={styles.whyTitle}>{card.title}</h3>
                </div>
                <p className={styles.whyDesc}>{card.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Executive Page CTA */}
        <PageCTA
          heading={service.ctaTitle}
          description={service.ctaDescription}
          primaryText={isFr ? "Lancer un Projet" : "Initiate Project"}
          primaryHref={isFr ? "/fr/contact" : "/contact"}
          secondaryText={isFr ? "Découvrir les Projets" : "Explore Deployments"}
          secondaryHref={isFr ? "/fr/projects" : "/projects"}
        />
      </div>
    </main>
  );
}
