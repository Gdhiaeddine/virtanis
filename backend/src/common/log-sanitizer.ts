/**
 * Redacts provider credentials, API tokens, request auth headers and other
 * secrets before they can reach logs.
 *
 * Provider credentials (HestiaCP/CyberPanel keys, PowerDNS/Cloudflare tokens,
 * Proxmox token secrets, ...) live in `ProviderCredential` encrypted at rest
 * and are only decrypted inside `src/lib/providers`. This module is the final
 * safety net for log output: adapter/service code never logs credentials, and
 * anything that formats errors or objects for logs goes through these helpers.
 */

export const REDACTED = '[REDACTED]';

export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf('@');
  if (at <= 1) return '***';
  return `${trimmed[0]}***${trimmed.slice(at)}`;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\s+/g, '');
  if (digits.length <= 4) return '****';
  return `***${digits.slice(-4)}`;
}

const SENSITIVE_KEYS = new Set([
  'authorization',
  'proxyauthorization',
  'cookie',
  'cookies',
  'setcookie',
  'xapikey',
  'xapitoken',
  'apikey',
  'apitoken',
  'apisecret',
  'tokensecret',
  'tokenid',
  'accesstoken',
  'refreshtoken',
  'clientsecret',
  'privatekey',
  'secret',
  'password',
  'passwd',
  'ownerpassword',
  'hash',
  'value',
  'valueencrypted',
  'credential',
  'credentials',
  'totpsecret',
  'totpsecretencrypted',
  'sessionsecret',
  'appsecret',
]);

/** Env vars whose values must never appear in log output. */
const SECRET_ENV_KEYS = [
  'PANEL_API_KEY',
  'DNS_API_TOKEN',
  'CLOUDFLARE_API_TOKEN',
  'CLOUDFLARE_API_KEY',
  'PROXMOX_TOKEN_SECRET',
  'WHM_API_TOKEN',
  'CHARGILY_API_KEY',
  'CHARGILY_SECRET_KEY',
  'CHARGILY_WEBHOOK_SECRET',
  'BREVO_API_KEY',
  'RESEND_API_KEY',
  'BACKUP_ENCRYPTION_KEY',
  'APP_SECRET',
  'SESSION_SECRET',
  'AUTH_SECRET',
  'CRON_SECRET',
  'OBSERVE_APP_SECRET',
];

function knownSecretValues(): string[] {
  const values = new Set<string>();
  for (const key of SECRET_ENV_KEYS) {
    const value = process.env[key]?.trim();
    if (value && value.length >= 6) values.add(value);
  }
  // Longer values first so a prefix of one secret cannot split another.
  return [...values].sort((a, b) => b.length - a.length);
}

const AUTH_HEADER_RE =
  /(["']?)\b(authorization|proxy-authorization|cookie|set-cookie|x-api-key|api-key|api_key|apiKey)\b\1(\s*[:=]\s*)("[^"]*"|'[^']*'|[^\r\n,;}]+)/gi;
const AUTH_SCHEME_RE = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi;
const SECRET_FIELD_RE =
  /(["']?)(api[_-]?key|api[_-]?token|api[_-]?secret|token[_-]?secret|token[_-]?id|access[_-]?token|refresh[_-]?token|client[_-]?secret|private[_-]?key|ownerPassword|password|passwd|secret|hash|valueEncrypted|value|credential|credentials)\1(\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,&;}\]]+)/gi;

/**
 * Redact secrets from a string destined for logs. Handles structured log
 * fragments (JSON, form-encoded, headers) as well as known env values.
 */
export function redactSecrets(input: unknown): string {
  let text =
    typeof input === 'string'
      ? input
      : input instanceof Error
        ? `${input.name}: ${input.message}`
        : String(input);

  for (const secret of knownSecretValues()) {
    if (text.includes(secret)) text = text.split(secret).join(REDACTED);
  }

  text = text
    // Credentials embedded in URLs: scheme://user:password@host
    .replace(
      /([a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+):([^/\s@]+)@/gi,
      `$1${REDACTED}@`,
    )
    // Proxmox API token syntax: PVEAPIToken=<id>=<secret>
    .replace(/PVEAPIToken=[^\s"',;}\]]+/gi, `PVEAPIToken=${REDACTED}`)
    // WHM API 1 header syntax: whm <reseller>:<token>
    .replace(/\bwhm\s+[A-Za-z0-9._-]+:[A-Za-z0-9._-]+/gi, `whm ${REDACTED}`)
    // Authorization / cookie / X-API-Key headers and assignments
    .replace(
      AUTH_HEADER_RE,
      (
        _match,
        quote: string,
        name: string,
        separator: string,
      ) => `${quote}${name}${quote}${separator}${REDACTED}`,
    )
    // Bearer / Basic credentials anywhere in a message
    .replace(AUTH_SCHEME_RE, `$1 ${REDACTED}`)
    // JSON / form-encoded / key=value secret fields
    .replace(
      SECRET_FIELD_RE,
      (_match, quote: string, name: string, separator: string) =>
        `${quote}${name}${quote}${separator}${REDACTED}`,
    );

  return text;
}

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEYS.has(key.replace(/[^a-z0-9]/gi, '').toLowerCase());
}

/**
 * Recursively redact sensitive keys and secret patterns from a value that is
 * about to be logged. Handles circular references and caps traversal depth.
 */
export function sanitizeLogValue(
  value: unknown,
  seen: WeakSet<object> = new WeakSet(),
  depth = 0,
): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactSecrets(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'symbol' || typeof value === 'function') {
    return String(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) return sanitizeErrorForLog(value);
  if (typeof value !== 'object') return redactSecrets(value);

  if (depth >= 6) return '[Truncated]';
  if (seen.has(value)) return '[Circular]';
  if (Buffer.isBuffer(value)) return `[Buffer ${value.length} bytes]`;

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => sanitizeLogValue(item, seen, depth + 1));
    }

    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = isSensitiveKey(key)
        ? REDACTED
        : sanitizeLogValue(entry, seen, depth + 1);
    }
    return result;
  } finally {
    seen.delete(value);
  }
}

/** Produce a safe plain-object summary of an error for structured logs. */
export function sanitizeErrorForLog(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    const result: Record<string, unknown> = {
      name: error.name,
      message: redactSecrets(error.message),
    };
    if (error.stack) result.stack = redactSecrets(error.stack);

    const extra = error as Error & {
      code?: unknown;
      status?: unknown;
      statusCode?: unknown;
      type?: unknown;
      cause?: unknown;
    };
    if (typeof extra.code === 'string' || typeof extra.code === 'number') {
      result.code = extra.code;
    }
    if (typeof extra.status === 'number') result.status = extra.status;
    if (typeof extra.statusCode === 'number') {
      result.statusCode = extra.statusCode;
    }
    if (typeof extra.type === 'string') result.type = extra.type;
    if (extra.cause !== undefined) {
      result.cause = sanitizeErrorForLog(extra.cause);
    }
    return result;
  }

  if (typeof error === 'object' && error !== null) {
    const sanitized = sanitizeLogValue(error);
    if (sanitized && typeof sanitized === 'object' && !Array.isArray(sanitized)) {
      return sanitized as Record<string, unknown>;
    }
    return { error: sanitized };
  }

  return { error: redactSecrets(error) };
}

/** Format an unknown error as a single redacted log line including stack. */
export function formatErrorForLog(error: unknown): string {
  if (error instanceof Error) {
    return redactSecrets(error.stack ?? `${error.name}: ${error.message}`);
  }
  if (typeof error === 'string') return redactSecrets(error);
  try {
    return redactSecrets(JSON.stringify(sanitizeLogValue(error)));
  } catch {
    return redactSecrets(String(error));
  }
}

/** Redacted error.message for single-line log messages. */
export function errorMessageForLog(error: unknown): string {
  return redactSecrets(error instanceof Error ? error.message : error);
}
