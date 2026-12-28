import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { PinoLogger } from './pino-logger.js';

/**
 * Emits structured JSON access logs for every HTTP API request without logging
 * request bodies, cookies, authorization headers, or PII.
 */
@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  constructor(private readonly logger: PinoLogger) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request & { requestId?: string }>();
    const res = http.getResponse<Response>();
    const startedAt = Date.now();
    const path = req.originalUrl?.split('?')[0] ?? req.url;

    return next.handle().pipe(
      finalize(() => {
        const durationMs = Date.now() - startedAt;
        this.logger.log(
          JSON.stringify({
            event: 'http.request',
            requestId: req.requestId ?? null,
            method: req.method,
            path,
            statusCode: res.statusCode,
            durationMs,
          }),
          'HTTP',
        );
      }),
    );
  }
}
