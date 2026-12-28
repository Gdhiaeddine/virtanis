import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CloudflareDnsProvider } from './dns-provider.interface.js';

describe('CloudflareDnsProvider', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('creates a new DNS record in an existing Cloudflare zone', async () => {
    const fetchMock = vi
      .fn()
      // 1. Lookup zone
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, result: [{ id: 'zone_1', name: 'example.dz' }] }),
          { status: 200 },
        ),
      )
      // 2. Lookup existing records
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, result: [] }), { status: 200 }),
      )
      // 3. Create record
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, result: { id: 'rec_1', name: 'www.example.dz' } }),
          { status: 200 },
        ),
      );
    globalThis.fetch = fetchMock as any;

    const provider = new CloudflareDnsProvider({ apiToken: 'cf_tok_123' });
    await provider.upsertRecord(1, {
      domainName: 'example.dz',
      type: 'A',
      name: 'www',
      value: '203.0.113.10',
      ttl: 3600,
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [createUrl, createInit] = fetchMock.mock.calls[2];
    expect(createUrl).toBe('https://api.cloudflare.com/client/v4/zones/zone_1/dns_records');
    expect(createInit.method).toBe('POST');
    expect(JSON.parse(createInit.body)).toEqual({
      type: 'A',
      name: 'www.example.dz',
      content: '203.0.113.10',
      ttl: 3600,
    });
  });

  it('auto-creates the Cloudflare zone when missing and accountId is configured', async () => {
    const fetchMock = vi
      .fn()
      // 1. Zone lookup empty
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, result: [] }), { status: 200 }))
      // 2. Create zone
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, result: { id: 'zone_new', name: 'newsite.dz' } }), {
          status: 200,
        }),
      )
      // 3. Record lookup empty
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, result: [] }), { status: 200 }))
      // 4. Create record
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, result: { id: 'rec_new' } }), { status: 200 }),
      );
    globalThis.fetch = fetchMock as any;

    const provider = new CloudflareDnsProvider({ apiToken: 'cf_tok_123', accountId: 'acc_99' });
    await provider.upsertRecord(1, {
      domainName: 'newsite.dz',
      type: 'MX',
      name: '@',
      value: 'mail.newsite.dz',
      ttl: 3600,
      priority: 10,
    });

    const [zoneCreateUrl, zoneCreateInit] = fetchMock.mock.calls[1];
    expect(zoneCreateUrl).toBe('https://api.cloudflare.com/client/v4/zones');
    expect(zoneCreateInit.method).toBe('POST');
    expect(JSON.parse(zoneCreateInit.body).account).toEqual({ id: 'acc_99' });
  });

  it('updates an existing DNS record with PATCH and deletes matching records', async () => {
    const fetchMock = vi
      .fn()
      // upsert: zone -> existing -> PATCH
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, result: [{ id: 'zone_1', name: 'example.dz' }] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            result: [{ id: 'rec_1', type: 'A', name: 'example.dz', content: '203.0.113.10' }],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, result: { id: 'rec_1' } }), { status: 200 }),
      )
      // delete: zone -> existing -> DELETE
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, result: [{ id: 'zone_1', name: 'example.dz' }] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            result: [{ id: 'rec_1', type: 'A', name: 'example.dz', content: '203.0.113.20' }],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, result: { id: 'rec_1' } }), { status: 200 }),
      );
    globalThis.fetch = fetchMock as any;

    const provider = new CloudflareDnsProvider({ apiToken: 'cf_tok_123' });
    await provider.upsertRecord(1, {
      domainName: 'example.dz',
      type: 'A',
      name: '@',
      value: '203.0.113.20',
      ttl: 1,
    });
    await provider.deleteRecord(1, {
      domainName: 'example.dz',
      type: 'A',
      name: '@',
      value: '203.0.113.20',
      ttl: 1,
    });

    expect(fetchMock.mock.calls[2][1].method).toBe('PATCH');
    expect(fetchMock.mock.calls[5][1].method).toBe('DELETE');
  });

  it('throws a clear error when Cloudflare returns an API error', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ success: false, errors: [{ code: 10000, message: 'Authentication error' }] }),
        { status: 403 },
      ),
    ) as any;

    const provider = new CloudflareDnsProvider({ apiToken: 'bad_token' });
    await expect(
      provider.upsertRecord(1, {
        domainName: 'example.dz',
        type: 'A',
        name: '@',
        value: '203.0.113.10',
        ttl: 3600,
      }),
    ).rejects.toThrow('Cloudflare API error: Authentication error');
  });
});
