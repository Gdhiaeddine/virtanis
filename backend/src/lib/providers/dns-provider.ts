import type { DnsRecordType } from '../../portal/portal.types.js';
import { ProviderCredentialService } from './provider-credential.service.js';

export type DnsProviderKind = 'powerdns' | 'cloudflare' | 'sandbox';

interface DnsConfig {
  provider: DnsProviderKind;
  apiUrl: string;
  apiToken: string;
}

async function getDnsConfig(
  credentialService: ProviderCredentialService,
  providerId: number,
): Promise<DnsConfig> {
  // Try to get credentials from database first
  const creds = await credentialService.getAllDecrypted(providerId);

  if (creds.api_url && creds.api_token) {
    return {
      provider: (creds.provider_type as DnsProviderKind) ?? 'sandbox',
      apiUrl: creds.api_url,
      apiToken: creds.api_token,
    };
  }

  // Fallback to environment variables (for backward compatibility)
  const provider = (process.env.DNS_PROVIDER ?? '').toLowerCase();
  const apiUrl = process.env.DNS_API_URL?.trim() ?? '';
  const apiToken = process.env.DNS_API_TOKEN?.trim() ?? '';

  return {
    provider:
      apiUrl &&
      apiToken &&
      (provider === 'powerdns' || provider === 'cloudflare')
        ? (provider as DnsProviderKind)
        : 'sandbox',
    apiUrl,
    apiToken,
  };
}

export async function syncDnsRecordToProvider(
  credentialService: ProviderCredentialService,
  providerId: number,
  input: {
    action: 'upsert' | 'delete';
    domainName: string;
    type: DnsRecordType;
    name: string;
    value: string;
    ttl: number;
    priority?: number;
  },
): Promise<void> {
  const cfg = await getDnsConfig(credentialService, providerId);
  if (cfg.provider === 'sandbox') return;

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