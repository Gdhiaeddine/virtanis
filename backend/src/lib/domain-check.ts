import dns from 'node:dns/promises';
import { getDomainPriceDzd, getDomainTld } from './hosting-plans.js';
import type { IRegistrar } from '../lib/providers/registrar.interface.js';

export const FULL_DOMAIN_REGEX =
  /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/i;

export const BARE_NAME_REGEX = /^(?!-)[a-z0-9-]{2,63}(?<!-)$/i;

/**
 * How authoritative a domain availability result is.
 *
 * - 'dns_only': derived from DNS lookups only; NOT definitive proof of
 *   availability or registration.
 * - 'rdap_confirmed': confirmed via RDAP protocol.
 * - 'registrar_confirmed': confirmed directly with the registrar API.
 */
export type DomainVerificationLevel = 'dns_only' | 'rdap_confirmed' | 'registrar_confirmed';

export interface DomainCheckResult {
  domain: string;
  tld: string;
  priceDzd: number;
  available: boolean | null;
  status: 'available' | 'taken' | 'unknown' | 'manual_processing' | 'unsupported';
  method: 'rdap' | 'dns' | 'registrar';
  verificationLevel: DomainVerificationLevel;
  manualProcessing?: boolean;
  documentsRequired?: string[];
  error?: string | null;
}

async function checkViaRdap(domain: string): Promise<DomainCheckResult | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(
      `https://rdap.org/domain/${encodeURIComponent(domain)}`,
      {
        method: 'GET',
        signal: controller.signal,
        headers: { Accept: 'application/rdap+json' },
        cache: 'no-store',
      },
    );

    if (res.status === 404) {
      return {
        domain,
        tld: getDomainTld(domain),
        priceDzd: getDomainPriceDzd(domain),
        available: true,
        status: 'available',
        method: 'rdap',
        verificationLevel: 'rdap_confirmed',
      };
    }
    if (res.ok) {
      return {
        domain,
        tld: getDomainTld(domain),
        priceDzd: getDomainPriceDzd(domain),
        available: false,
        status: 'taken',
        method: 'rdap',
        verificationLevel: 'rdap_confirmed',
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
        status: 'taken',
        method: 'dns',
        verificationLevel: 'dns_only',
      };
    }
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOTFOUND' || code === 'ENODATA') {
      try {
        const aRecords = await dns.resolve4(domain);
        if (aRecords && aRecords.length > 0) {
          return {
            domain,
            tld,
            priceDzd,
            available: false,
            status: 'taken',
            method: 'dns',
            verificationLevel: 'dns_only',
          };
        }
      } catch (innerErr) {
        const innerCode = (innerErr as NodeJS.ErrnoException)?.code;
        if (innerCode === 'ENOTFOUND' || innerCode === 'ENODATA') {
          return {
            domain,
            tld,
            priceDzd,
            available: true,
            status: 'available',
            method: 'dns',
            verificationLevel: 'dns_only',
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
    status: 'unknown',
    method: 'dns',
    verificationLevel: 'dns_only',
  };
}

/**
 * Checks domain availability directly with the registrar.
 *
 * This is the authoritative check used before registration. DNS and RDAP
 * results are only hints; the registrar is the source of truth.
 */
export async function checkAvailabilityViaRegistrar(
  domain: string,
  registrar: IRegistrar,
  providerId?: number,
): Promise<DomainCheckResult> {
  const tld = getDomainTld(domain);
  const priceDzd = getDomainPriceDzd(domain);

  try {
    const result = await registrar.checkAvailability(providerId ?? 0, domain);
    return {
      domain,
      tld,
      priceDzd,
      available: result.available,
      status: result.status,
      method: 'registrar',
      verificationLevel: 'registrar_confirmed',
      manualProcessing: result.manualProcessing ?? false,
      documentsRequired: result.documentsRequired ?? undefined,
      error: result.error ?? null,
    };
  } catch (error) {
    return {
      domain,
      tld,
      priceDzd,
      available: null,
      status: 'unknown',
      method: 'registrar',
      verificationLevel: 'registrar_confirmed',
      error: error instanceof Error ? error.message : 'Registrar check failed',
    };
  }
}

/** Checks availability and DZD price for a single full domain name. */
export async function checkSingleDomain(
  domain: string,
): Promise<DomainCheckResult> {
  const normalized = domain.trim().toLowerCase();
  if (!normalized.endsWith('.dz')) {
    const rdap = await checkViaRdap(normalized);
    if (rdap) return rdap;
  }
  return checkViaDns(normalized);
}
