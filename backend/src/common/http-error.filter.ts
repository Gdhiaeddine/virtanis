import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
} from '@nestjs/common';
import type { Response } from 'express';
import { PinoLogger } from './pino-logger.js';
import { REQUEST_ID_HEADER } from './request-id.middleware.js';
import { redactSecrets, sanitizeErrorForLog } from './log-sanitizer.js';

/**
 * The API contract fixes error bodies as `{ error: string }`, so every
 * `HttpException` is mapped to that shape here (validation pipes and guards
 * throw `HttpException`s too, so they are covered as well). The request id
 * stays out of the body and rides in the `X-Request-ID` response header that
 * `RequestIdMiddleware` sets on every response.
 *
 * A body the JSON parser cannot read reaches this filter as a 400; the
 * original Next.js routes answered each of those with their own wording.
 */
const JSON_PARSE_MESSAGE_BY_PATH: Record<string, string> = {
  '/api/checkout': 'Invalid JSON payload.',
  '/api/portal/action': 'Invalid JSON payload',
  '/api/admin/action': 'Invalid JSON payload',
  '/api/provision': 'Invalid JSON payload',
};

const JSON_PARSE_FAILURE =
  /JSON at position|Unexpected (?:token|end of JSON input)/i;

function messageOf(body: unknown, exception: HttpException): string {
  if (typeof body === 'string') return body;
  const message = (body as { message?: unknown } | null)?.message;
  if (typeof message === 'string') return message;
  if (Array.isArray(message)) return message.map(String).join('; ');
  return exception.message;
}

/**
 * Terminus answers a failed probe with the full health-check result
 * (`{ status, info, error }`). That body is the point of the endpoint, so it
 * passes through untouched instead of being flattened to `{ error }`.
 */
function isHealthCheckResult(body: unknown): boolean {
  if (typeof body !== 'object' || body === null) return false;
  const status = (body as { status?: unknown }).status;
  return status === 'ok' || status === 'error' || status === 'degraded';
}

function getRequestId(host: ArgumentsHost): string | undefined {
  const req = host.switchToHttp().getRequest<{ requestId?: string; headers?: Record<string, string | string[] | undefined> }>();
  return req.requestId ?? (req.headers?.[REQUEST_ID_HEADER] as string | undefined);
}

@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  constructor(@Inject(PinoLogger) private readonly logger: PinoLogger) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const requestId = getRequestId(host);
    const path = host.switchToHttp().getRequest<{ path?: string }>().path;
    const pino = this.logger.getLogger();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (isHealthCheckResult(body)) {
        pino.warn({ requestId, path, status }, `HTTP ${status}: health check failed`);
        res.status(status).json(body);
        return;
      }
      let message = redactSecrets(messageOf(body, exception));
      if (status === 400 && JSON_PARSE_FAILURE.test(message)) {
        message =
          JSON_PARSE_MESSAGE_BY_PATH[path ?? ''] ??
          'Invalid request body.';
      }
      pino.warn({ requestId, path, status }, `HTTP ${status}: ${message}`);
      res.status(status).json({ error: message });
      return;
    }

    const error = exception as {
      statusCode?: number;
      status?: number;
      type?: string;
      message?: string;
    };
    const status = error.statusCode ?? error.status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      let message = redactSecrets(error.message ?? 'Bad Request');
      if (
        error.type === 'entity.parse.failed' ||
        JSON_PARSE_FAILURE.test(message)
      ) {
        message =
          JSON_PARSE_MESSAGE_BY_PATH[path ?? ''] ??
          'Invalid request body.';
      }
      pino.warn({ requestId, path, status }, `HTTP ${status}: ${message}`);
      res.status(status).json({ error: message });
      return;
    }

    const message = redactSecrets(error.message ?? 'Unknown error');
    const stack =
      exception instanceof Error
        ? redactSecrets(
            exception.stack ?? `${exception.name}: ${exception.message}`,
          )
        : redactSecrets(String(exception));
    // Never pass the raw exception object: SDK/HTTP errors can retain request
    // config or headers (including provider credentials) as enumerable fields.
    pino.error(
      { requestId, path, stack, err: sanitizeErrorForLog(exception) },
      `Internal server error: ${message}`,
    );
    res
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json({ error: 'Internal server error' });
  }
}
