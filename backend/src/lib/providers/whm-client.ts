import { redactSecrets } from '../../common/log-sanitizer.js';
import {
  ProviderError,
  classifyProviderReason,
  normalizeProviderError,
  providerError,
  statusToProviderCode,
} from './provider-errors.js';

export interface WhmHttpClientConfig {
  baseUrl: string;
  username: string;
  token: string;
  fetchImpl?: typeof fetch;
  allowedHosts?: string[];
  timeoutMs?: number;
  maxRetries?: number;
  minIntervalMs?: number;
  allowPrivateHosts?: boolean;
}

export interface WhmRequestOptions {
  retryable?: boolean;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface WhmCallResult<T = any> {
  data: T;
  metadata: Record<string, unknown>;
  raw: Record<string, unknown>;
}

const PRIVATE_HOST_RE = /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.|\[?::1\]?)/i;

export function normalizeWhmBaseUrl(input: string): string {
  const raw = input.trim();
  if (!raw) throw providerError('VALIDATION', 'Provider hostname is required.');
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw providerError('VALIDATION', 'Provider endpoint is not a valid URL.');
  }
  if (url.protocol !== 'https:') {
    throw providerError('VALIDATION', 'Provider endpoints must use HTTPS.');
  }
  if (url.username || url.password) {
    throw providerError('VALIDATION', 'Provider endpoint must not contain embedded credentials.');
  }
  if (!url.hostname) {
    throw providerError('VALIDATION', 'Provider hostname is required.');
  }
  // WHM API 1 listens on 2087 by default. Keep an explicit non-default port
  // (for example a custom proxy port) but never silently fall back to 443.
  if (!url.port) {
    url.port = '2087';
  }
  return url.origin;
}

function parseAllowedHosts(): string[] {
  const raw = process.env.WHM_ALLOWED_HOSTS?.trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

export class WhmHttpClient {
  readonly baseUrl: string;
  readonly baseHostname: string;
  private readonly username: string;
  private readonly token: string;
  private readonly fetchImpl?: typeof fetch;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly minIntervalMs: number;
  private readonly allowedHosts: string[];
  private lastRequestAt = 0;

  constructor(config: WhmHttpClientConfig) {
    this.baseUrl = normalizeWhmBaseUrl(config.baseUrl);
    const parsed = new URL(this.baseUrl);
    this.baseHostname = parsed.hostname.toLowerCase();
    this.username = config.username.trim();
    this.token = config.token.trim();
    if (!this.username || !this.token) {
      throw providerError('AUTH_FAILED', 'Provider credentials are not configured.');
    }
    this.fetchImpl = config.fetchImpl;
    this.timeoutMs = Math.max(1000, config.timeoutMs ?? 15_000);
    this.maxRetries = Math.max(0, Math.min(3, config.maxRetries ?? 1));
    this.minIntervalMs = Math.max(0, config.minIntervalMs ?? 25);
    this.allowedHosts = (config.allowedHosts ?? parseAllowedHosts()).map((h) => h.toLowerCase());

    const allowPrivate =
      config.allowPrivateHosts ??
      Boolean(config.fetchImpl) ??
      process.env.WHM_ALLOW_PRIVATE_HOSTS === 'true';
    if (PRIVATE_HOST_RE.test(this.baseHostname) && process.env.WHM_ALLOW_PRIVATE_HOSTS !== 'true' && !allowPrivate) {
      throw providerError('VALIDATION', 'Provider hostname resolves to a private or loopback address.');
    }
    if (this.allowedHosts.length > 0) {
      const hostWithPort = parsed.host.toLowerCase();
      if (!this.allowedHosts.includes(this.baseHostname) && !this.allowedHosts.includes(hostWithPort)) {
        throw providerError('VALIDATION', 'Provider hostname is not in the configured allowlist.');
      }
    }
  }

  assertAllowedUrl(urlValue: string): string {
    let url: URL;
    try {
      url = new URL(urlValue);
    } catch {
      throw providerError('INCONSISTENT_RESPONSE', 'Provider returned an invalid redirect URL.');
    }
    if (url.protocol !== 'https:') {
      throw providerError('INCONSISTENT_RESPONSE', 'Provider returned an insecure redirect URL.');
    }
    if (url.username || url.password) {
      throw providerError('INCONSISTENT_RESPONSE', 'Provider returned a redirect URL with embedded credentials.');
    }
    const host = url.hostname.toLowerCase();
    const allowed = new Set<string>([this.baseHostname, ...this.allowedHosts]);
    if (!allowed.has(host)) {
      throw providerError('INCONSISTENT_RESPONSE', 'Provider returned a redirect URL outside the approved host.');
    }
    return url.toString();
  }

  private async waitForRateLimit(): Promise<void> {
    if (this.minIntervalMs <= 0) return;
    const now = Date.now();
    const wait = this.lastRequestAt + this.minIntervalMs - now;
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    this.lastRequestAt = Date.now();
  }

  private async fetchWithTimeout(url: URL, init: RequestInit, timeoutMs: number): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const fetchFn = this.fetchImpl ?? globalThis.fetch;
      if (typeof fetchFn !== 'function') {
        throw providerError('PROVIDER_UNAVAILABLE', 'HTTP transport is unavailable.');
      }
      return await fetchFn(url.toString(), { ...init, signal: controller.signal });
    } catch (error) {
      const code = (error as { name?: string })?.name;
      if (code === 'AbortError') {
        throw providerError('TIMEOUT', 'Provider request timed out.');
      }
      if (error instanceof ProviderError) throw error;
      throw normalizeProviderError(error, 'PROVIDER_UNAVAILABLE');
    } finally {
      clearTimeout(timer);
    }
  }

  async call<T = any>(
    functionName: string,
    params: Record<string, string | number | boolean | undefined | null> = {},
    options: WhmRequestOptions = {},
  ): Promise<WhmCallResult<T>> {
    if (!/^[a-zA-Z0-9_]+$/.test(functionName)) {
      throw providerError('VALIDATION', 'Invalid provider function name.');
    }
    const url = new URL(`/json-api/${functionName}`, this.baseUrl);
    url.searchParams.set('api.version', '1');

    const body = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null) continue;
      body.set(key, String(value));
    }

    const retryable = options.retryable !== false;
    const maxRetries = Math.max(0, Math.min(3, options.maxRetries ?? this.maxRetries));
    const timeoutMs = Math.max(1000, options.timeoutMs ?? this.timeoutMs);
    let lastError: ProviderError | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      await this.waitForRateLimit();
      try {
        const response = await this.fetchWithTimeout(
          url,
          {
            method: 'POST',
            headers: {
              Authorization: `whm ${this.username}:${this.token}`,
              'Content-Type': 'application/x-www-form-urlencoded',
              Accept: 'application/json',
            },
            body: body.toString(),
          },
          timeoutMs,
        );

        const text = await response.text();
        let parsed: unknown;
        try {
          parsed = text ? JSON.parse(text) : null;
        } catch {
          throw providerError(
            'INCONSISTENT_RESPONSE',
            response.ok
              ? 'Provider returned a non-JSON response.'
              : `Provider returned HTTP ${response.status} with a non-JSON response.`,
            { status: response.status },
          );
        }

        if (!response.ok) {
          const reason =
            (parsed as any)?.metadata?.reason ??
            (parsed as any)?.reason ??
            (parsed as any)?.error ??
            '';
          const code = statusToProviderCode(response.status);
          const message = reason
            ? redactSecrets(String(reason))
            : `Provider request failed with HTTP ${response.status}.`;
          const error = providerError(code, message, { status: response.status });
          if (retryable && error.retryable && attempt < maxRetries) {
            lastError = error;
            continue;
          }
          throw error;
        }

        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw providerError('INCONSISTENT_RESPONSE', 'Provider returned an unexpected response shape.');
        }
        return this.validateResponse<T>(parsed as Record<string, unknown>);
      } catch (error) {
        const normalized = normalizeProviderError(error);
        lastError = normalized;
        if (retryable && normalized.retryable && attempt < maxRetries) {
          continue;
        }
        throw normalized;
      }
    }

    throw lastError ?? providerError('PROVIDER_UNAVAILABLE', 'Provider request failed.');
  }

  private validateResponse<T>(raw: Record<string, unknown>): WhmCallResult<T> {
    const metadata =
      raw.metadata && typeof raw.metadata === 'object' && !Array.isArray(raw.metadata)
        ? (raw.metadata as Record<string, unknown>)
        : {};
    const resultValue = metadata.result ?? raw.result ?? metadata.status ?? raw.status;
    if (resultValue === undefined || resultValue === null) {
      throw providerError('INCONSISTENT_RESPONSE', 'Provider response did not include a result status.');
    }
    const success =
      resultValue === 1 ||
      resultValue === '1' ||
      resultValue === true ||
      String(resultValue).toLowerCase() === 'success';
    if (!success) {
      const reason =
        metadata.reason ??
        raw.reason ??
        metadata.statusmsg ??
        raw.statusmsg ??
        'Provider rejected the request.';
      const message = redactSecrets(String(reason));
      throw providerError(classifyProviderReason(message), message);
    }

    const data = (raw.data ?? {}) as T;
    // Some UAPI responses are wrapped inside WHM's data envelope and expose
    // their own status/errors fields.
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const maybe = data as Record<string, unknown>;
      if (maybe.status !== undefined && (maybe.status === 0 || maybe.status === '0' || maybe.status === false)) {
        const errors = maybe.errors ?? maybe.error ?? 'UAPI request failed.';
        const text = Array.isArray(errors) ? errors.join('; ') : String(errors);
        throw providerError('VALIDATION', redactSecrets(text));
      }
    }
    return { data, metadata, raw };
  }

  async callJetBackup<T = any>(
    functionName: string,
    params: Record<string, string | number | boolean | undefined | null> = {},
    options: WhmRequestOptions = {},
  ): Promise<WhmCallResult<T>> {
    if (!/^[a-zA-Z0-9_]+$/.test(functionName)) {
      throw providerError('VALIDATION', 'Invalid provider function name.');
    }
    const url = new URL('/jetbackup5api', this.baseUrl);
    url.searchParams.set('api.version', '1');
    url.searchParams.set('function', functionName);
    const body = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null) continue;
      body.set(key, String(value));
    }
    await this.waitForRateLimit();
    const response = await this.fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          Authorization: `whm ${this.username}:${this.token}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: body.toString(),
      },
      options.timeoutMs ?? this.timeoutMs,
    );
    const text = await response.text();
    let parsed: unknown;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      throw providerError('INCONSISTENT_RESPONSE', 'JetBackup returned a non-JSON response.', {
        status: response.status,
      });
    }
    if (!response.ok) {
      const code = statusToProviderCode(response.status);
      throw providerError(code, `JetBackup request failed with HTTP ${response.status}.`, {
        status: response.status,
      });
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw providerError('INCONSISTENT_RESPONSE', 'JetBackup returned an unexpected response shape.');
    }
    const obj = parsed as Record<string, unknown>;
    const resultValue = (obj.metadata as any)?.result ?? obj.result ?? obj.status;
    if (resultValue !== undefined && resultValue !== null) {
      const success = resultValue === 1 || resultValue === '1' || resultValue === true || String(resultValue).toLowerCase() === 'success';
      if (!success) {
        const reason = (obj.metadata as any)?.reason ?? obj.message ?? obj.reason ?? 'JetBackup rejected the request.';
        const message = redactSecrets(String(reason));
        throw providerError(classifyProviderReason(message), message);
      }
    }
    const data = (obj.data ?? obj) as T;
    return {
      data,
      metadata: (obj.metadata as Record<string, unknown>) ?? {},
      raw: obj,
    };
  }
}
