import { Injectable, LoggerService } from '@nestjs/common';
import pino, {
  type Logger,
  type LoggerOptions,
  type DestinationStream,
} from 'pino';
import { REDACTED, redactSecrets, sanitizeLogValue } from './log-sanitizer.js';

/**
 * Pino redaction paths for structured log objects. Keep these in sync with
 * `SENSITIVE_KEYS` in `log-sanitizer.ts`: even if a caller accidentally logs a
 * request/credential object, the secret value is replaced before serialization.
 */
export const PINO_REDACT_PATHS = [
  'authorization',
  'cookie',
  'apiKey',
  'apiToken',
  'apiSecret',
  'tokenSecret',
  'tokenId',
  'password',
  'secret',
  'valueEncrypted',
  'email',
  'phone',
  'customerEmail',
  'toEmail',
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]',
  'headers.authorization',
  'headers.cookie',
  'headers["x-api-key"]',
  '*.authorization',
  '*.cookie',
  '*.apiKey',
  '*.apiToken',
  '*.apiSecret',
  '*.tokenSecret',
  '*.tokenId',
  '*.password',
  '*.secret',
  '*.valueEncrypted',
  '*.email',
  '*.phone',
  '*.customerEmail',
  '*.toEmail',
  '*.*.authorization',
  '*.*.cookie',
  '*.*.apiKey',
  '*.*.apiToken',
  '*.*.apiSecret',
  '*.*.tokenSecret',
  '*.*.tokenId',
  '*.*.password',
  '*.*.secret',
  '*.*.valueEncrypted',
];

function loggerOptions(level: string): LoggerOptions {
  return {
    level,
    base: {
      service: 'virtanis-backend',
      pid: process.pid,
    },
    formatters: {
      level: (label) => ({ level: label }),
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: PINO_REDACT_PATHS,
      censor: REDACTED,
    },
  };
}

function buildLogger(stream?: DestinationStream): Logger {
  const isDev = process.env.NODE_ENV !== 'production';
  const options = loggerOptions(
    process.env.LOG_LEVEL ?? (isDev ? 'debug' : 'info'),
  );

  if (stream) return pino(options, stream);
  if (isDev) {
    return pino({
      ...options,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      },
    });
  }
  return pino(options);
}

/** Custom Pino logger service with request ID support and secret redaction */
@Injectable()
export class PinoLogger implements LoggerService {
  private logger: Logger;
  private requestId?: string;

  constructor() {
    this.logger = buildLogger();
  }

  private static fromLogger(logger: Logger): PinoLogger {
    const instance = Object.create(PinoLogger.prototype) as PinoLogger;
    instance.logger = logger;
    return instance;
  }

  /** Internal factory used by `createPinoLogger` to target a custom stream. */
  static fromStream(stream: DestinationStream): PinoLogger {
    return PinoLogger.fromLogger(buildLogger(stream));
  }

  /** Set the request ID for the current request context */
  setRequestId(requestId: string): void {
    this.requestId = requestId;
  }

  /** Clear the request ID */
  clearRequestId(): void {
    this.requestId = undefined;
  }

  /** Get the base log object with request ID if available */
  private base(): Record<string, unknown> {
    return this.requestId ? { requestId: this.requestId } : {};
  }

  log(message: string, context?: string): void {
    this.logger.info({ ...this.base(), context }, redactSecrets(message));
  }

  error(message: string, trace?: string, context?: string): void {
    this.logger.error(
      {
        ...this.base(),
        context,
        err: trace === undefined ? undefined : redactSecrets(trace),
      },
      redactSecrets(message),
    );
  }

  warn(message: string, context?: string): void {
    this.logger.warn({ ...this.base(), context }, redactSecrets(message));
  }

  debug(message: string, context?: string): void {
    this.logger.debug({ ...this.base(), context }, redactSecrets(message));
  }

  verbose(message: string, context?: string): void {
    this.logger.trace({ ...this.base(), context }, redactSecrets(message));
  }

  /** Get the underlying Pino logger for advanced usage */
  getLogger(): Logger {
    return this.logger;
  }

  /** Create a child logger with additional bindings */
  child(bindings: Record<string, unknown>): PinoLogger {
    const childLogger = PinoLogger.fromLogger(
      this.logger.child(
        sanitizeLogValue(bindings) as Record<string, unknown>,
      ),
    );
    childLogger.requestId = this.requestId;
    return childLogger;
  }
}

/** Factory function to create logger with custom stream */
export function createPinoLogger(stream?: DestinationStream): PinoLogger {
  return stream ? PinoLogger.fromStream(stream) : new PinoLogger();
}
