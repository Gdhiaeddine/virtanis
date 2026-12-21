import { describe, expect, it, vi } from 'vitest';
import { WhmHttpClient, normalizeWhmBaseUrl } from './whm-client.js';
import { ProviderError } from './provider-errors.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function ok(data: unknown = {}, metadata: Record<string, unknown> = {}) {
  return jsonResponse({
    metadata: { result: 1, reason: 'OK', ...metadata },
    data,
  });
}

function makeClient(fetchImpl: typeof fetch, overrides: Record<string, unknown> = {}) {
  return new WhmHttpClient({
    baseUrl: 'https://whm.example.com:2087',
    username: 'reseller',
    token: 'secret-token',
    fetchImpl,
    allowedHosts: [],
    minIntervalMs: 0,
    maxRetries: 1,
    ...overrides,
  });
}

describe('normalizeWhmBaseUrl', () => {
  it('defaults a bare hostname or HTTPS origin to WHM port 2087', () => {
    expect(normalizeWhmBaseUrl('whm.example.com')).toBe('https://whm.example.com:2087');
    expect(normalizeWhmBaseUrl('https://whm.example.com')).toBe('https://whm.example.com:2087');
    expect(normalizeWhmBaseUrl(' https://whm.example.com/ ')).toBe(
      'https://whm.example.com:2087',
    );
  });

  it('keeps an explicit non-default port', () => {
    expect(normalizeWhmBaseUrl('https://whm.example.com:8443')).toBe(
      'https://whm.example.com:8443',
    );
  });

  it('rejects non-HTTPS endpoints, invalid URLs and embedded credentials', () => {
    expect(() => normalizeWhmBaseUrl('http://whm.example.com')).toThrow(ProviderError);
    expect(() => normalizeWhmBaseUrl('not a url')).toThrow(/valid URL/i);
    expect(() => normalizeWhmBaseUrl('https://user:pass@whm.example.com')).toThrow(
      /embedded credentials/i,
    );
    expect(() => normalizeWhmBaseUrl('')).toThrow(/hostname is required/i);
  });
});

describe('WhmHttpClient', () => {
  it('POSTs form-encoded params to /json-api/{fn} with WHM token authorization', async () => {
    const fetchImpl = vi.fn(async () => ok({ result: 1 }));
    const client = makeClient(fetchImpl as unknown as typeof fetch);

    const result = await client.call(
      'createacct',
      { username: 'alice', plan: 'virtanis_v_start', skip: undefined, empty: null },
      { retryable: false },
    );

    expect(result.data).toEqual({ result: 1 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://whm.example.com:2087/json-api/createacct?api.version=1');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      Authorization: 'whm reseller:secret-token',
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    });
    expect(String(init.body)).toBe('username=alice&plan=virtanis_v_start');
  });

  it('rejects invalid function names before making a request', async () => {
    const fetchImpl = vi.fn();
    const client = makeClient(fetchImpl as unknown as typeof fetch);
    await expect(client.call('../evil')).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('retries retryable failures but not non-retryable mutations', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ metadata: { result: 0, reason: 'Server busy' } }, 503),
    );
    const client = makeClient(fetchImpl as unknown as typeof fetch);

    await expect(client.call('listaccts')).rejects.toMatchObject({
      code: 'PROVIDER_UNAVAILABLE',
      status: 503,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    fetchImpl.mockClear();
    await expect(
      client.call('removeacct', { user: 'alice' }, { retryable: false }),
    ).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('maps HTTP errors and provider reasons to provider error codes', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ metadata: { result: 0, reason: 'Invalid token' } }, 401),
    );
    const client = makeClient(fetchImpl as unknown as typeof fetch);
    await expect(client.call('listaccts')).rejects.toMatchObject({
      code: 'AUTH_FAILED',
      status: 401,
    });
  });

  it('handles non-JSON, malformed and inconsistent provider responses', async () => {
    const htmlFetch = vi.fn(async () => new Response('<html>oops</html>', { status: 200 }));
    await expect(makeClient(htmlFetch as unknown as typeof fetch).call('listaccts')).rejects.toMatchObject({
      code: 'INCONSISTENT_RESPONSE',
    });

    const arrayFetch = vi.fn(async () => jsonResponse([1, 2, 3]));
    await expect(makeClient(arrayFetch as unknown as typeof fetch).call('listaccts')).rejects.toMatchObject({
      code: 'INCONSISTENT_RESPONSE',
    });

    const noStatusFetch = vi.fn(async () => jsonResponse({ data: {} }));
    await expect(makeClient(noStatusFetch as unknown as typeof fetch).call('listaccts')).rejects.toMatchObject({
      code: 'INCONSISTENT_RESPONSE',
      message: expect.stringMatching(/result status/i),
    });
  });

  it('classifies WHM metadata failures and nested UAPI failures', async () => {
    const existsFetch = vi.fn(async () =>
      jsonResponse({ metadata: { result: 0, reason: 'Account already exists' } }),
    );
    await expect(makeClient(existsFetch as unknown as typeof fetch).call('createacct')).rejects.toMatchObject({
      code: 'CONFLICT',
    });

    const uapiFetch = vi.fn(async () =>
      jsonResponse({
        metadata: { result: 1 },
        data: { status: 0, errors: ['Password is too weak', 'Domain invalid'] },
      }),
    );
    await expect(makeClient(uapiFetch as unknown as typeof fetch).call('cpanel_uapi')).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Password is too weak; Domain invalid',
    });
  });

  it('validates redirect URLs against the approved host and HTTPS', () => {
    const client = makeClient(vi.fn() as unknown as typeof fetch);
    expect(client.assertAllowedUrl('https://whm.example.com:2087/session')).toBe(
      'https://whm.example.com:2087/session',
    );
    expect(() => client.assertAllowedUrl('http://whm.example.com/session')).toThrow(
      /insecure redirect/i,
    );
    expect(() => client.assertAllowedUrl('https://evil.example.net/session')).toThrow(
      /outside the approved host/i,
    );
  });
});
