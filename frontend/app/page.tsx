import type { Metadata } from "next";
import Hero from "./components/Hero";
import HostingPlans from "./components/HostingPlans";
import Skills from "./components/Skills";
import Projects from "./components/Projects";
import About from "./components/About";
import HostingFAQ from "./components/HostingFAQ";
import Contact from "./components/Contact";
import SpaceshipScrollFX from "./components/SpaceshipScrollFX";

export const metadata: Metadata = {
  title: "Virtanis | High-Speed Web Hosting in Algeria (From 1,990 DA/year)",
  description:
    "Launch and scale websites with Virtanis Web Hosting. Annual DZD plans (V-Student, V-Start, V-Business, V-Pro) with NVMe disk, mailboxes, databases and PHP, plus Node.js and Redis on higher plans.",
  alternates: {
    canonical: "https://virtanis.com",
    languages: {
      en: "https://virtanis.com",
      fr: "https://virtanis.com/fr",
      "x-default": "https://virtanis.com",
    },
  },
  openGraph: {
    title: "Virtanis | High-Speed Web Hosting in Algeria (From 1,990 DA/year)",
    description:
      "Fast, reliable NVMe web hosting with PHP support starting at 1,990 DA/year; Node.js and Redis on higher plans.",
    url: "https://virtanis.com",
    siteName: "Virtanis Hosting",
    type: "website",
    locale: "en_US",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Virtanis — High-Speed Web Hosting",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Virtanis | High-Speed Web Hosting in Algeria (From 1,990 DA/year)",
    description:
      "Fast, reliable NVMe web hosting with PHP support starting at 1,990 DA/year; Node.js and Redis on higher plans.",
    images: ["/og-image.png"],
  },
};

export default function Home() {
  return (
    <main className="flex flex-col flex-1">
      <SpaceshipScrollFX />
      <Hero locale="en" />
      <HostingPlans locale="en" />
      <Skills locale="en" />
      <Projects locale="en" />
      <About locale="en" />
      <HostingFAQ locale="en" />
      <Contact locale="en" />
    </main>
  );
}
