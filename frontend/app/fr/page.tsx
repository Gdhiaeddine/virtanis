import type { Metadata } from "next";
import Hero from "../components/Hero";
import HostingPlans from "../components/HostingPlans";
import Skills from "../components/Skills";
import Projects from "../components/Projects";
import About from "../components/About";
import HostingFAQ from "../components/HostingFAQ";
import Contact from "../components/Contact";
import SpaceshipScrollFX from "../components/SpaceshipScrollFX";

export const metadata: Metadata = {
  title: "Virtanis | Hébergement Web Haute Vitesse en Algérie (Dès 1 990 DA/an)",
  description:
    "Lancez et développez vos sites avec Virtanis Hébergement Web. Forfaits annuels en DZD (V-Student, V-Start, V-Business, V-Pro) avec SSD NVMe, boîtes mail, bases de données et PHP, ainsi que Node.js et Redis sur les forfaits supérieurs.",
  alternates: {
    canonical: "https://virtanis.com/fr",
    languages: {
      en: "https://virtanis.com",
      fr: "https://virtanis.com/fr",
      "x-default": "https://virtanis.com",
    },
  },
  openGraph: {
    title: "Virtanis | Hébergement Web Haute Vitesse en Algérie (Dès 1 990 DA/an)",
    description:
      "Hébergement web NVMe rapide et fiable avec support PHP dès 1 990 DA/an ; Node.js et Redis sur les forfaits supérieurs.",
    url: "https://virtanis.com/fr",
    siteName: "Virtanis Hosting",
    type: "website",
    locale: "fr_FR",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Virtanis — Hébergement Web Haute Performance",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Virtanis | Hébergement Web Haute Vitesse en Algérie (Dès 1 990 DA/an)",
    description:
      "Hébergement web NVMe rapide et fiable avec support PHP dès 1 990 DA/an ; Node.js et Redis sur les forfaits supérieurs.",
    images: ["/og-image.png"],
  },
};

export default function FrenchHome() {
  return (
    <main className="flex flex-col flex-1">
      <SpaceshipScrollFX />
      <Hero locale="fr" />
      <HostingPlans locale="fr" />
      <Skills locale="fr" />
      <Projects locale="fr" />
      <About locale="fr" />
      <HostingFAQ locale="fr" />
      <Contact locale="fr" />
    </main>
  );
}
