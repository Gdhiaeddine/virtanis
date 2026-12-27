import dns from 'node:dns/promises';

/**
 * Result of checking DNS propagation for a single record at one resolver.
 */
export interface DnsPropagationCheck {
  resolver: string;
  resolved: boolean;
  values: string[];
  error: string | null;
}

/**
 * Result of checking DNS propagation across multiple public resolvers.
 */
export interface DnsPropagationResult {
  domain: string;
  type: string;
  name: string;
  expectedValue: string;
  totalResolvers: number;
  resolvedResolvers: number;
  propagationPercent: number;
  fullyPropagated: boolean;
  checks: DnsPropagationCheck[];
  checkedAt: string;
}

/**
 * Public DNS resolvers used to verify propagation.
 * Using multiple resolvers across different networks gives a realistic
 * picture of how widely a DNS change has propagated.
 */
const PUBLIC_RESOLVERS = [
  { name: 'Cloudflare', address: '1.1.1.1' },
  { name: 'Google', address: '8.8.8.8' },
  { name: 'Quad9', address: '9.9.9.9' },
  { name: 'OpenDNS', address: '208.67.222.222' },
] as const;

/**
 * Guidance text shown to customers after DNS changes, based on propagation
 * status. Record types that typically propagate faster (A, AAAA, CNAME) get
 * shorter estimates than MX/TXT which can take longer due to caching.
 */
export function propagationGuidance(
  recordType: string,
  percent: number,
): string {
  if (percent === 100) {
    return 'Your DNS change has propagated to all monitored resolvers. It should be visible worldwide shortly.';
  }
  if (percent >= 75) {
    return 'Your DNS change is propagating well and should reach most resolvers within a few hours.';
  }
  if (percent >= 25) {
    return 'Your DNS change is partially propagated. Please allow up to 24-48 hours for full propagation.';
  }
  return 'Your DNS change has not yet propagated to monitored resolvers. This is normal immediately after a change; allow up to 24-48 hours.';
}

/**
 * Checks DNS propagation for a record by querying multiple public resolvers.
 *
 * Returns the percentage of resolvers that have returned the expected value,
 * along with per-resolver details. This is a best-effort check: DNS caching
 * and resolver differences mean results may not reflect global propagation.
 */
export async function checkDnsPropagation(
  domain: string,
  type: string,
  name: string,
  expectedValue: string,
): Promise<DnsPropagationResult> {
  const fqdn = name === '@' ? domain : `${name}.${domain}`;
  const checks: DnsPropagationCheck[] = [];

  // Query each resolver with a short timeout so a slow resolver doesn't block
  const results = await Promise.allSettled(
    PUBLIC_RESOLVERS.map(async (resolver) => {
      // Use a dedicated Resolver instance so each query targets a specific
      // public resolver instead of the system default.
      const customResolver = new dns.Resolver();
      customResolver.setServers([resolver.address]);
      try {
        const records = await Promise.race([
          customResolver.resolve(fqdn, type as any),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('DNS resolution timeout')), 5000),
          ),
        ]);
        const values = Array.isArray(records) ? records : [records];
        const resolved = values.some((v) =>
          String(v).includes(expectedValue.trim()),
        );
        return {
          resolver: resolver.name,
          resolved,
          values: values.map(String),
          error: null,
        };
      } catch (error) {
        return {
          resolver: resolver.name,
          resolved: false,
          values: [],
          error: error instanceof Error ? error.message : 'Resolution failed',
        };
      }
    }),
  );

  for (const result of results) {
    if (result.status === 'fulfilled') {
      checks.push(result.value);
    } else {
      checks.push({
        resolver: 'unknown',
        resolved: false,
        values: [],
        error: result.reason instanceof Error
          ? result.reason.message
          : 'Resolution failed',
      });
    }
  }

  const resolvedResolvers = checks.filter((c) => c.resolved).length;
  const propagationPercent = Math.round(
    (resolvedResolvers / checks.length) * 100,
  );

  return {
    domain,
    type,
    name,
    expectedValue,
    totalResolvers: checks.length,
    resolvedResolvers,
    propagationPercent,
    fullyPropagated: propagationPercent === 100,
    checks,
    checkedAt: new Date().toISOString(),
  };
}
