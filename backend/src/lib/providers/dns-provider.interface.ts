import type { DnsRecordType } from '../../portal/portal.types.js';
import { syncCloudflareDnsRecord } from './dns-provider.js';

/** Interface for DNS provider operations */
export interface IDnsProvider {
  readonly providerName: string;
  readonly isConfigured: boolean;

  upsertRecord(providerId: number, input: {
    domainName: string;
    type: DnsRecordType;
    name: string;
    value: string;
    ttl: number;
    priority?: number;
  }): Promise<void>;

  deleteRecord(providerId: number, input: {
    domainName: string;
    type: DnsRecordType;
    name: string;
    value: string;
    ttl: number;
    priority?: number;
  }): Promise<void>;
}

/** Sandbox implementation for local development */
export class SandboxDnsProvider implements IDnsProvider {
  readonly providerName = 'sandbox';
  readonly isConfigured = false;

  async upsertRecord(providerId: number): Promise<void> {
  }

  async deleteRecord(providerId: number): Promise<void> {
  }
}

/** PowerDNS implementation */
export class PowerDnsProvider implements IDnsProvider {
  readonly providerName = 'powerdns';
  readonly isConfigured: boolean;

  private readonly apiUrl: string;
  private readonly apiKey: string;

  constructor(config: { apiUrl: string; apiKey: string }) {
    this.apiUrl = config.apiUrl;
    this.apiKey = config.apiKey;
    this.isConfigured = Boolean(config.apiUrl && config.apiKey);
  }

  async upsertRecord(providerId: number, input: {
    domainName: string;
    type: DnsRecordType;
    name: string;
    value: string;
    ttl: number;
    priority?: number;
  }): Promise<void> {
    if (!this.isConfigured) throw new Error('PowerDNS not configured');

    const fqdn =
      input.name === '@'
        ? `${input.domainName}.`
        : `${input.name}.${input.domainName}.`;
    const content =
      input.type === 'MX' && input.priority !== undefined
        ? `${input.priority} ${input.value}`
        : input.value;

    const res = await fetch(
      `${this.apiUrl.replace(/\/$/, '')}/api/v1/servers/localhost/zones/${input.domainName}.`,
      {
        method: 'PATCH',
        headers: {
          'X-API-Key': this.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          rrsets: [
            {
              name: fqdn,
              type: input.type,
              ttl: input.ttl,
              changetype: 'REPLACE',
              records: [{ content, disabled: false }],
            },
          ],
        }),
      },
    );

    if (!res.ok) {
      throw new Error(`PowerDNS API error (${res.status})`);
    }
  }

  async deleteRecord(providerId: number, input: {
    domainName: string;
    type: DnsRecordType;
    name: string;
    value: string;
    ttl: number;
    priority?: number;
  }): Promise<void> {
    if (!this.isConfigured) throw new Error('PowerDNS not configured');

    const fqdn =
      input.name === '@'
        ? `${input.domainName}.`
        : `${input.name}.${input.domainName}.`;

    const res = await fetch(
      `${this.apiUrl.replace(/\/$/, '')}/api/v1/servers/localhost/zones/${input.domainName}.`,
      {
        method: 'PATCH',
        headers: {
          'X-API-Key': this.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          rrsets: [
            {
              name: fqdn,
              type: input.type,
              ttl: input.ttl,
              changetype: 'DELETE',
              records: [],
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

/** Cloudflare DNS implementation */
export class CloudflareDnsProvider implements IDnsProvider {
  readonly providerName = 'cloudflare';
  readonly isConfigured: boolean;
  private readonly apiToken: string;
  private readonly accountId?: string;

  constructor(config: { apiToken: string; accountId?: string }) {
    this.apiToken = config.apiToken;
    this.accountId = config.accountId;
    this.isConfigured = Boolean(config.apiToken);
  }

  async upsertRecord(_providerId: number, input: {
    domainName: string;
    type: DnsRecordType;
    name: string;
    value: string;
    ttl: number;
    priority?: number;
  }): Promise<void> {
    if (!this.isConfigured) throw new Error('Cloudflare DNS provider not configured');
    await syncCloudflareDnsRecord(
      { apiToken: this.apiToken, accountId: this.accountId },
      { ...input, action: 'upsert' },
    );
  }

  async deleteRecord(_providerId: number, input: {
    domainName: string;
    type: DnsRecordType;
    name: string;
    value: string;
    ttl: number;
    priority?: number;
  }): Promise<void> {
    if (!this.isConfigured) throw new Error('Cloudflare DNS provider not configured');
    await syncCloudflareDnsRecord(
      { apiToken: this.apiToken, accountId: this.accountId },
      { ...input, action: 'delete' },
    );
  }
}