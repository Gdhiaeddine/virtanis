import type { MetadataRoute } from "next";

const BASE_URL = "https://virtanis.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    "",
    "/fr",
    "/checkout",
    "/fr/checkout",
    "/status",
    "/fr/status",
    "/contact",
    "/fr/contact",
    "/login",
    "/fr/login",
    "/services",
    "/fr/services",
    "/projects",
    "/fr/projects",
    "/about",
    "/fr/about",
    "/skills",
    "/fr/skills",
  ];

  const now = new Date();
  return routes.map((route) => ({
    url: `${BASE_URL}${route}`,
    lastModified: now,
    changeFrequency: route === "/status" || route === "/fr/status" ? "hourly" : "weekly",
    priority: route === "" || route === "/fr" ? 1 : 0.8,
  }));
}
