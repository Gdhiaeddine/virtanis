import dns from "node:dns/promises";
import { getDomainPriceDzd, getDomainTld } from "@/app/data/hosting-plans";

export const FULL_DOMAIN_REGEX =
  /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/i;

export const BARE_NAME_REGEX = /^(?!-)[a-z0-9-]{2,63}(?<!-)$/i;

export interface DomainCheckResult {
  domain: string;
  tld: string;
  priceDzd: number;
  available: boolean | null;
  status: "available" | "taken" | "unknown";
  method: "rdap" | "dns";
}

async function checkViaRdap(domain: string): Promise<DomainCheckResult | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(
      `https://rdap.org/domain/${encodeURIComponent(domain)}`,
      {
        method: "GET",
        signal: controller.signal,
        headers: { Accept: "application/rdap+json" },
        cache: "no-store",
      }
    );

    if (res.status === 404) {
      return {
        domain,
        tld: getDomainTld(domain),
        priceDzd: getDomainPriceDzd(domain),
        available: true,
        status: "available",
        method: "rdap",
      };
    }
    if (res.ok) {
      return {
        domain,
        tld: getDomainTld(domain),
        priceDzd: getDomainPriceDzd(domain),
        available: false,
        status: "taken",
        method: "rdap",
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function checkViaDns(domain: string): Promise<DomainCheckResult> {
  const tld = getDomainTld(domain);
  const priceDzd = getDomainPriceDzd(domain);

  try {
    const nsRecords = await dns.resolveNs(domain);
    if (nsRecords && nsRecords.length > 0) {
      return {
        domain,
        tld,
        priceDzd,
        available: false,
        status: "taken",
        method: "dns",
      };
    }
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOTFOUND" || code === "ENODATA") {
      try {
        const aRecords = await dns.resolve4(domain);
        if (aRecords && aRecords.length > 0) {
          return {
            domain,
            tld,
            priceDzd,
            available: false,
            status: "taken",
            method: "dns",
          };
        }
      } catch (innerErr) {
        const innerCode = (innerErr as NodeJS.ErrnoException)?.code;
        if (innerCode === "ENOTFOUND" || innerCode === "ENODATA") {
          return {
            domain,
            tld,
            priceDzd,
            available: true,
            status: "available",
            method: "dns",
          };
        }
      }
    }
  }

  return {
    domain,
    tld,
    priceDzd,
    available: null,
    status: "unknown",
    method: "dns",
  };
}

/** Checks availability and DZD price for a single full domain name. */
export async function checkSingleDomain(
  domain: string
): Promise<DomainCheckResult> {
  const normalized = domain.trim().toLowerCase();
  if (!normalized.endsWith(".dz")) {
    const rdap = await checkViaRdap(normalized);
    if (rdap) return rdap;
  }
  return checkViaDns(normalized);
}
