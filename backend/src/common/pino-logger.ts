import { Injectable, LoggerService } from '@nestjs/common';
import pino, { Logger, LoggerOptions, DestinationStream } from 'pino';

/** Custom Pino logger service with request ID support */
@Injectable()
export class PinoLogger implements LoggerService {
  private logger: Logger;
  private requestId?: string;

  constructor() {
    const isDev = process.env.NODE_ENV !== 'production';
    const options: LoggerOptions = {
      level: process.env.LOG_LEVEL ?? (isDev ? 'debug' : 'info'),
      base: {
        service: 'virtanis-backend',
        pid: process.pid,
      },
      formatters: {
        level: (label) => ({ level: label }),
      },
      timestamp: pino.stdTimeFunctions.isoTime,
    };

    if (isDev) {
      this.logger = pino({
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
    } else {
      this.logger = pino(options);
    }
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
    this.logger.info({ ...this.base(), context }, message);
  }

  error(message: string, trace?: string, context?: string): void {
    this.logger.error({ ...this.base(), context, err: trace }, message);
  }

  warn(message: string, context?: string): void {
    this.logger.warn({ ...this.base(), context }, message);
  }

  debug(message: string, context?: string): void {
    this.logger.debug({ ...this.base(), context }, message);
  }

  verbose(message: string, context?: string): void {
    this.logger.trace({ ...this.base(), context }, message);
  }

  /** Get the underlying Pino logger for advanced usage */
  getLogger(): Logger {
    return this.logger;
  }

  /** Create a child logger with additional bindings */
  child(bindings: Record<string, unknown>): PinoLogger {
    const childLogger = new PinoLogger();
    childLogger.logger = this.logger.child(bindings);
    childLogger.requestId = this.requestId;
    return childLogger;
  }
}

/** Factory function to create logger with custom stream */
export function createPinoLogger(stream?: DestinationStream): PinoLogger {
  const logger = new PinoLogger();
  if (stream) {
    const options: LoggerOptions = {
      level: process.env.LOG_LEVEL ?? 'info',
      base: { service: 'virtanis-backend', pid: process.pid },
      formatters: { level: (label) => ({ level: label }) },
      timestamp: pino.stdTimeFunctions.isoTime,
    };
    const newLogger = pino(options, stream);
    logger['logger'] = newLogger;
  }
  return logger;
}