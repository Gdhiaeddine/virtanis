import { redactSecrets } from '../../common/log-sanitizer.js';

export type ProviderErrorCode =
  | 'AUTH_FAILED'
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PERMISSION_DENIED'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'PROVIDER_UNAVAILABLE'
  | 'UNSUPPORTED'
  | 'INCONSISTENT_RESPONSE'
  | 'PARTIAL_FAILURE';

export interface ProviderErrorOptions {
  status?: number;
  retryable?: boolean;
  details?: Record<string, unknown>;
  cause?: unknown;
}

export class ProviderError extends Error {
  readonly code: ProviderErrorCode;
  readonly status?: number;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;

  constructor(code: ProviderErrorCode, message: string, options: ProviderErrorOptions = {}) {
    super(redactSecrets(message));
    this.name = 'ProviderError';
    this.code = code;
    this.status = options.status;
    this.retryable = options.retryable ?? ['TIMEOUT', 'RATE_LIMITED', 'PROVIDER_UNAVAILABLE', 'PARTIAL_FAILURE'].includes(code);
    this.details = options.details;
    if (options.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = options.cause;
    }
  }

  toJSON() {
    return {
      code: this.code,
      message: this.message,
      status: this.status,
      retryable: this.retryable,
    };
  }
}

const RETRYABLE_CODES = new Set<ProviderErrorCode>([
  'TIMEOUT',
  'RATE_LIMITED',
  'PROVIDER_UNAVAILABLE',
  'PARTIAL_FAILURE',
]);

export function providerError(
  code: ProviderErrorCode,
  message: string,
  options: ProviderErrorOptions = {},
): ProviderError {
  return new ProviderError(code, message, options);
}

export function isProviderError(error: unknown): error is ProviderError {
  return error instanceof ProviderError;
}

export function normalizeProviderError(
  error: unknown,
  fallback: ProviderErrorCode = 'PROVIDER_UNAVAILABLE',
): ProviderError {
  if (error instanceof ProviderError) return error;
  if (error instanceof Error) {
    const name = error.name.toLowerCase();
    if (name === 'aborterror' || name === 'timeouterror' || name.includes('timeout')) {
      return new ProviderError('TIMEOUT', 'Provider request timed out.', { retryable: true, cause: error });
    }
    return new ProviderError(fallback, 'Provider request failed.', {
      retryable: RETRYABLE_CODES.has(fallback),
      cause: error,
    });
  }
  return new ProviderError(fallback, 'Provider request failed.', {
    retryable: RETRYABLE_CODES.has(fallback),
  });
}

export function statusToProviderCode(status: number): ProviderErrorCode {
  if (status === 401) return 'AUTH_FAILED';
  if (status === 403) return 'PERMISSION_DENIED';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 422 || status === 400) return 'VALIDATION';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 408 || status === 504) return 'TIMEOUT';
  if (status >= 500) return 'PROVIDER_UNAVAILABLE';
  return 'PROVIDER_UNAVAILABLE';
}

export function classifyProviderReason(reason: string): ProviderErrorCode {
  const text = reason.toLowerCase();
  if (
    text.includes('token') && (text.includes('invalid') || text.includes('expired') || text.includes('missing')) ||
    text.includes('authentication') ||
    text.includes('login') ||
    text.includes('unauthorized') ||
    text.includes('access denied') && text.includes('auth')
  ) {
    return 'AUTH_FAILED';
  }
  if (text.includes('permission') || text.includes('not allowed') || text.includes('reseller') || text.includes('forbidden') || text.includes('privilege')) {
    return 'PERMISSION_DENIED';
  }
  if (text.includes('already exists') || text.includes('exists already') || text.includes('duplicate') || text.includes('already present')) {
    return 'CONFLICT';
  }
  if (text.includes('does not exist') || text.includes('not found') || text.includes('no such') || text.includes('unknown user') || text.includes('no account')) {
    return 'NOT_FOUND';
  }
  if (text.includes('rate limit') || text.includes('too many') || text.includes('throttl')) {
    return 'RATE_LIMITED';
  }
  if (text.includes('timeout') || text.includes('timed out')) {
    return 'TIMEOUT';
  }
  if (text.includes('unsupported') || text.includes('not supported') || text.includes('not available') || text.includes('disabled')) {
    return 'UNSUPPORTED';
  }
  if (text.includes('invalid') || text.includes('required') || text.includes('must ') || text.includes('malformed') || text.includes('missing')) {
    return 'VALIDATION';
  }
  return 'VALIDATION';
}

export function providerErrorToHttpStatus(code: ProviderErrorCode): number {
  switch (code) {
    case 'AUTH_FAILED':
      return 502;
    case 'VALIDATION':
      return 400;
    case 'NOT_FOUND':
      return 404;
    case 'CONFLICT':
      return 409;
    case 'PERMISSION_DENIED':
      return 403;
    case 'RATE_LIMITED':
      return 429;
    case 'TIMEOUT':
      return 504;
    case 'UNSUPPORTED':
      return 501;
    case 'INCONSISTENT_RESPONSE':
      return 502;
    case 'PARTIAL_FAILURE':
      return 502;
    case 'PROVIDER_UNAVAILABLE':
    default:
      return 503;
  }
}
