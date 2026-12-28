import type { DnsRecordType } from '../../portal/portal.types.js';
import { ProviderCredentialService } from './provider-credential.service.js';

export type DnsProviderKind = 'powerdns' | 'cloudflare' | 'sandbox';

const CLOUDFLARE_API_BASE = 'https://api.cloudflare.com/client/v4';

interface DnsConfig {
  provider: DnsProviderKind;
  apiUrl: string;
  apiToken: string;
  accountId?: string;
}

export interface DnsSyncInput {
  action: 'upsert' | 'delete';
  domainName: string;
  type: DnsRecordType;
  name: string;
  value: string;
  ttl: number;
  priority?: number;
}

interface CloudflareZone {
  id: string;
  name: string;
  name_servers?: string[];
}

interface CloudflareDnsRecord {
  id: string;
  type: string;
  name: string;
  content: string;
}

function normalizeFqdn(name: string, domainName: string): string {
  const cleanDomain = domainName.trim().toLowerCase().replace(/\.$/, '');
  const cleanName = name.trim().toLowerCase().replace(/\.$/, '');
  if (!cleanName || cleanName === '@') return cleanDomain;
  if (cleanName === cleanDomain || cleanName.endsWith(`.${cleanDomain}`)) {
    return cleanName;
  }
  return `${cleanName}.${cleanDomain}`;
}

async function cfRequest<T>(
  apiToken: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(`${CLOUDFLARE_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  const payload = (await res.json().catch(() => null)) as {
    success?: boolean;
    errors?: Array<{ code?: number; message?: string }>;
    result?: T;
  } | null;

  if (!res.ok || !payload?.success) {
    const msg =
      payload?.errors?.map((e) => e.message).filter(Boolean).join('; ') ||
      `HTTP ${res.status}`;
    throw new Error(`Cloudflare API error: ${msg}`);
  }

  return payload.result as T;
}

async function resolveOrCreateCloudflareZone(
  apiToken: string,
  domainName: string,
  accountId?: string,
): Promise<CloudflareZone> {
  const cleanDomain = domainName.trim().toLowerCase().replace(/\.$/, '');
  const zones = await cfRequest<CloudflareZone[]>(
    apiToken,
    `/zones?name=${encodeURIComponent(cleanDomain)}`,
  );
  if (zones.length > 0) {
    return zones[0];
  }

  if (!accountId) {
    throw new Error(
      `Cloudflare zone "${cleanDomain}" not found and CLOUDFLARE_ACCOUNT_ID is not configured to auto-create it.`,
    );
  }

  return cfRequest<CloudflareZone>(apiToken, '/zones', {
    method: 'POST',
    body: JSON.stringify({
      name: cleanDomain,
      account: { id: accountId },
      type: 'full',
      jump_start: false,
    }),
  });
}

export async function syncCloudflareDnsRecord(
  config: { apiToken: string; accountId?: string },
  input: DnsSyncInput,
): Promise<void> {
  if (!config.apiToken) {
    throw new Error('Cloudflare API token is not configured');
  }

  const zone = await resolveOrCreateCloudflareZone(
    config.apiToken,
    input.domainName,
    config.accountId,
  );
  const fqdn = normalizeFqdn(input.name, input.domainName);
  const existing = await cfRequest<CloudflareDnsRecord[]>(
    config.apiToken,
    `/zones/${zone.id}/dns_records?type=${encodeURIComponent(input.type)}&name=${encodeURIComponent(fqdn)}`,
  );

  if (input.action === 'delete') {
    const targets = existing.filter((r) => !input.value || r.content === input.value);
    const toDelete = targets.length > 0 ? targets : existing;
    for (const rec of toDelete) {
      await cfRequest(
        config.apiToken,
        `/zones/${zone.id}/dns_records/${rec.id}`,
        { method: 'DELETE' },
      );
    }
    return;
  }

  // Cloudflare accepts ttl: 1 (auto) or >= 60 seconds
  const ttl = input.ttl === 1 ? 1 : Math.max(60, Math.round(input.ttl || 3600));
  const body: Record<string, unknown> = {
    type: input.type,
    name: fqdn,
    content: input.value.trim(),
    ttl,
  };
  if (input.type === 'MX' || input.type === 'SRV') {
    body.priority = input.priority ?? 10;
  }

  if (existing.length > 0) {
    await cfRequest(
      config.apiToken,
      `/zones/${zone.id}/dns_records/${existing[0].id}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      },
    );
  } else {
    await cfRequest(config.apiToken, `/zones/${zone.id}/dns_records`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }
}

async function getDnsConfig(
  credentialService: ProviderCredentialService,
  providerId: number,
): Promise<DnsConfig> {
  const creds = await credentialService.getAllDecrypted(providerId);

  if (creds.api_token) {
    const kind = (creds.provider_type as DnsProviderKind) ?? 'sandbox';
    if (kind === 'cloudflare') {
      return {
        provider: 'cloudflare',
        apiUrl: CLOUDFLARE_API_BASE,
        apiToken: creds.api_token,
        accountId: creds.account_id || process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || undefined,
      };
    }
    if (creds.api_url) {
      return {
        provider: kind,
        apiUrl: creds.api_url,
        apiToken: creds.api_token,
      };
    }
  }

  const provider = (process.env.DNS_PROVIDER ?? '').toLowerCase();
  if (provider === 'cloudflare') {
    const token =
      process.env.CLOUDFLARE_API_TOKEN?.trim() ||
      process.env.DNS_API_TOKEN?.trim() ||
      '';
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || undefined;
    if (token) {
      return {
        provider: 'cloudflare',
        apiUrl: CLOUDFLARE_API_BASE,
        apiToken: token,
        accountId,
      };
    }
  }

  const apiUrl = process.env.DNS_API_URL?.trim() ?? '';
  const apiToken = process.env.DNS_API_TOKEN?.trim() ?? '';

  return {
    provider: apiUrl && apiToken && provider === 'powerdns' ? 'powerdns' : 'sandbox',
    apiUrl,
    apiToken,
  };
}

export async function syncDnsRecordToProvider(
  credentialService: ProviderCredentialService,
  providerId: number,
  input: DnsSyncInput,
): Promise<void> {
  const cfg = await getDnsConfig(credentialService, providerId);
  if (cfg.provider === 'sandbox') return;

  if (cfg.provider === 'cloudflare') {
    await syncCloudflareDnsRecord(
      { apiToken: cfg.apiToken, accountId: cfg.accountId },
      input,
    );
    return;
  }

  if (cfg.provider === 'powerdns') {
    const fqdn =
      input.name === '@'
        ? `${input.domainName}.`
        : `${input.name}.${input.domainName}.`;
    const content =
      input.type === 'MX' && input.priority !== undefined
        ? `${input.priority} ${input.value}`
        : input.value;

    const res = await fetch(
      `${cfg.apiUrl.replace(/\/$/, '')}/api/v1/servers/localhost/zones/${input.domainName}.`,
      {
        method: 'PATCH',
        headers: {
          'X-API-Key': cfg.apiToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          rrsets: [
            {
              name: fqdn,
              type: input.type,
              ttl: input.ttl,
              changetype: input.action === 'delete' ? 'DELETE' : 'REPLACE',
              records:
                input.action === 'delete' ? [] : [{ content, disabled: false }],
            },
          ],
        }),
      },
    );
    if (!res.ok) {
      throw new Error(`PowerDNS API error (${res.status})`);
    }
  }
}
