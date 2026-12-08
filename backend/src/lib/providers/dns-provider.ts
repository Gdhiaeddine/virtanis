import type { DnsRecordType } from '../../portal/portal.types.js';

function getDnsConfig() {
  const provider = (process.env.DNS_PROVIDER ?? '').toLowerCase();
  const apiUrl = process.env.DNS_API_URL?.trim() ?? '';
  const apiToken = process.env.DNS_API_TOKEN?.trim() ?? '';
  return {
    provider:
      apiUrl &&
      apiToken &&
      (provider === 'powerdns' || provider === 'cloudflare')
        ? (provider as 'powerdns' | 'cloudflare')
        : ('sandbox' as const),
    apiUrl,
    apiToken,
  };
}

export async function syncDnsRecordToProvider(input: {
  action: 'upsert' | 'delete';
  domainName: string;
  type: DnsRecordType;
  name: string;
  value: string;
  ttl: number;
  priority?: number;
}): Promise<void> {
  const cfg = getDnsConfig();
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
