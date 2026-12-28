"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, BookOpen, Search, Star } from "lucide-react";
import { PageHeader } from "../_components/ui";
import { api } from "@/lib/api-client";

interface KbArticle {
  id: string;
  category: string;
  title: string;
  description: string;
  popular?: boolean;
  content: string[];
  relatedIds: string[];
}

const ARTICLES: KbArticle[] = [
  {
    id: "kb-getting-started",
    category: "Getting Started",
    title: "Deploying your first Node.js or PHP site on Virtanis",
    description:
      "Connect your domain, upload code via Git/FTP, and enable HTTPS in under 5 minutes.",
    popular: true,
    content: [
      "Every Virtanis Web Hosting container comes pre-configured with PHP 8.2/8.3, Node.js 20 LTS, and Redis 7.",
      "1. Point your domain nameservers to ns1.virtanis.net and ns2.virtanis.net.",
      "2. Open Web Hosting -> Manage -> Access Information to retrieve your FTP hostname or Control Panel link.",
      "3. Once DNS propagates, open SSL Certificates and click Enable SSL to issue a free Let's Encrypt certificate.",
    ],
    relatedIds: ["kb-dns-propagation", "kb-ssl-auto"],
  },
  {
    id: "kb-dz-domains",
    category: "Domains",
    title: "NIC.DZ (.dz) domain registration and transfer rules",
    description:
      "Required documents, nameserver rules, and renewal timelines for .dz domains.",
    popular: true,
    content: [
      ".dz domains are managed by NIC.DZ. Unlike .com/.net domains, .dz domains do not use standard EPP transfer codes.",
      "To update registrant contacts or transfer a .dz domain, open a Domains ticket with your company NIF/RC or signed authorization.",
      "We recommend keeping Auto-Renewal enabled at least 14 days prior to expiration.",
    ],
    relatedIds: ["kb-dns-propagation"],
  },
  {
    id: "kb-hosting-quotas",
    category: "Web Hosting",
    title: "Understanding NVMe disk quotas and Redis caching",
    description:
      "How shared hosting disk limits, soft quotas, and email storage are calculated.",
    content: [
      "Your hosting disk quota covers website files, databases, and email mailboxes combined.",
      "Entry student plans use a soft quota notice before throttling writes; Business plans enforce strict isolated container quotas.",
    ],
    relatedIds: ["kb-email-imap"],
  },
  {
    id: "kb-email-imap",
    category: "Email",
    title: "Configuring IMAP & SMTP in Outlook, Apple Mail, and Thunderbird",
    description:
      "Server hostnames, SSL/TLS ports (993 / 465), and SPF/DKIM deliverability.",
    popular: true,
    content: [
      "Incoming IMAP Server: mail.virtanis.net — Port 993 (SSL/TLS).",
      "Outgoing SMTP Server: mail.virtanis.net — Port 465 (SSL/TLS) with full email authentication.",
      "Do not delete the protected MX, SPF, or DMARC records in DNS Manager, as they ensure inbox delivery.",
    ],
    relatedIds: ["kb-dns-propagation"],
  },
  {
    id: "kb-dns-propagation",
    category: "DNS",
    title: "DNS record types (A, AAAA, CNAME, MX, TXT) and propagation",
    description:
      "Best practices for editing zone records without disrupting live email.",
    content: [
      "Use A records to map hostnames to IPv4 addresses and CNAME records for aliases like www.",
      "Lower TTL to 300 seconds before planned server migrations to minimize propagation delay.",
    ],
    relatedIds: ["kb-email-imap", "kb-ssl-auto"],
  },
  {
    id: "kb-vps-ssh",
    category: "VPS",
    title: "Connecting to your KVM VPS via SSH and hardening root access",
    description:
      "Connect with SSH keys, configure UFW firewall rules, and schedule snapshots.",
    content: [
      "Connect using: ssh root@<public-ip> -p 22.",
      "We recommend disabling password authentication in /etc/ssh/sshd_config once your SSH public key is installed.",
      "Use the VPS Power Management tab for safe restarts and OS reinstalls.",
    ],
    relatedIds: ["kb-ssl-auto"],
  },
  {
    id: "kb-billing-dzd",
    category: "Billing",
    title: "Paying invoices in DZD via CIB, Edahabia, BaridiMob, and Bank Transfer",
    description:
      "Instant Chargily Pay settlement vs manual BaridiMob receipt verification.",
    content: [
      "CIB and Edahabia payments are processed immediately through Chargily Pay v2 with automatic invoice settlement.",
      "For BaridiMob or corporate Bank Transfer, upload your transfer reference under Billing -> Payment Methods.",
    ],
    relatedIds: ["kb-getting-started"],
  },
  {
    id: "kb-ssl-auto",
    category: "Security",
    title: "SSL/TLS certificates and Two-Factor Authentication (2FA)",
    description:
      "Keep customer logins and websites encrypted with Let's Encrypt and TOTP 2FA.",
    content: [
      "Let's Encrypt certificates renew automatically 30 days before expiration when DNS points to Virtanis.",
      "Enable 2FA under Account -> Security to protect your billing and server controls.",
    ],
    relatedIds: ["kb-vps-ssh"],
  },
];

const CATEGORIES = [
  "All",
  "Getting Started",
  "Domains",
  "Web Hosting",
  "Email",
  "DNS",
  "VPS",
  "Billing",
  "Security",
];

export default function KnowledgeBasePage() {
  const [articles, setArticles] = useState<KbArticle[]>(ARTICLES);
  const [categories, setCategories] = useState<string[]>(CATEGORIES);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.portal
      .getKnowledgeBase()
      .then((res) => {
        if (!active || !res?.articles?.length) return;
        setArticles(
          res.articles.map((a) => ({
            id: a.id,
            category: a.category,
            title: a.title,
            description: a.summary,
            content: a.steps,
            relatedIds: a.relatedIds,
          }))
        );
        if (res.categories?.length) setCategories(res.categories);
      })
      .catch(() => {
        // Keep bundled fallback articles if endpoint is unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    return articles.filter((a) => {
      const matchCat = category === "All" || a.category === category;
      const q = query.trim().toLowerCase();
      const matchQ =
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [articles, query, category]);

  const activeArticle = articles.find((a) => a.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Knowledge Base"
        subtitle="Documentation, DNS guides, and billing walkthroughs for Virtanis Hosting."
      />

      {activeArticle ? (
        <div className="max-w-3xl space-y-6">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#666666] hover:text-[#111111] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Knowledge Base
          </button>

          <article className="rounded-lg border border-[#EAEAEA] bg-white p-6 sm:p-8 space-y-4">
            <span className="inline-block px-2.5 py-0.5 rounded bg-[#FAFAFA] border border-[#EAEAEA] text-[11px] font-medium text-[#666666]">
              {activeArticle.category}
            </span>
            <h2
              className="text-xl font-semibold text-[#111111]"
              style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
            >
              {activeArticle.title}
            </h2>
            <p className="text-sm text-[#666666]">
              {activeArticle.description}
            </p>
            <div className="pt-4 border-t border-[#EAEAEA] space-y-3 text-sm text-[#111111] leading-relaxed">
              {activeArticle.content.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
          </article>

          {activeArticle.relatedIds.length > 0 && (
            <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#666666]">
                Related Articles
              </h3>
              <div className="space-y-2">
                {activeArticle.relatedIds.map((rid) => {
                  const rel = articles.find((a) => a.id === rid);
                  if (!rel) return null;
                  return (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => setSelectedId(rel.id)}
                      className="block w-full text-left px-3 py-2 rounded-md hover:bg-[#FAFAFA] text-sm font-medium text-[#111111] cursor-pointer"
                    >
                      {rel.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Search + Categories */}
          <div className="rounded-lg border border-[#EAEAEA] bg-white p-4 space-y-4">
            <div className="relative max-w-lg">
              <Search className="w-4 h-4 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search guides, DNS setup, SSL, or DZD billing..."
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] text-sm focus:outline-none focus:border-[#111111] focus:bg-white"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                    category === cat
                      ? "bg-[#111111] text-white"
                      : "bg-[#FAFAFA] border border-[#EAEAEA] text-[#555555] hover:text-[#111111]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Popular Articles */}
          {!query && category === "All" && (
            <div className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#666666] flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-[#dc2626]" /> Popular Articles
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {articles.filter((a) => a.popular).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setSelectedId(a.id)}
                    className="text-left rounded-lg border border-[#EAEAEA] bg-white p-4 hover:border-[#111111] transition-colors space-y-1.5 cursor-pointer"
                  >
                    <span className="text-[11px] font-medium text-[#dc2626]">
                      {a.category}
                    </span>
                    <p className="text-sm font-semibold text-[#111111]">
                      {a.title}
                    </p>
                    <p className="text-xs text-[#666666] line-clamp-2">
                      {a.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* All Matching Articles */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setSelectedId(a.id)}
                className="text-left rounded-lg border border-[#EAEAEA] bg-white p-5 hover:border-[#111111] transition-colors flex items-start gap-3 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-[#666666] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-[#777777]">
                      {a.category}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#111111]">
                    {a.title}
                  </p>
                  <p className="text-xs text-[#666666]">{a.description}</p>
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
