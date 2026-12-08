import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

/**
 * The API contract fixes error bodies as `{ error: string }`, so every
 * `HttpException` is mapped to that shape here (validation pipes and guards
 * throw `HttpException`s too, so they are covered as well).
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

@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      let message = messageOf(exception.getResponse(), exception);
      if (status === 400 && JSON_PARSE_FAILURE.test(message)) {
        message =
          JSON_PARSE_MESSAGE_BY_PATH[res.req?.path ?? ''] ??
          'Invalid request body.';
      }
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
      let message = error.message ?? 'Bad Request';
      if (
        error.type === 'entity.parse.failed' ||
        JSON_PARSE_FAILURE.test(message)
      ) {
        message =
          JSON_PARSE_MESSAGE_BY_PATH[res.req?.path ?? ''] ??
          'Invalid request body.';
      }
      res.status(status).json({ error: message });
      return;
    }

    this.logger.error(
      exception instanceof Error ? exception.stack : String(exception),
    );
    res
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json({ error: 'Internal server error' });
  }
}
