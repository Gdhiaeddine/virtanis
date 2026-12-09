import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import { HttpErrorFilter } from './common/http-error.filter.js';
import { PinoLogger } from './common/pino-logger.js';
import { RequestIdMiddleware } from './common/request-id.middleware.js';

/**
 * HTTP settings that live outside the module graph, shared by `main.ts` and
 * the e2e tests (the testing app never runs `main.ts`).
 */
export function configureApp(app: INestApplication) {
  // CORS - allow frontend origin with credentials (cookies)
  const allowedOrigins = [
    'http://localhost:3000',
    'http://localhost:3001',
    'https://virtanis.net',
    'https://www.virtanis.net',
  ];
  const origin = process.env.CORS_ORIGIN?.split(',').map(s => s.trim()) ?? allowedOrigins;
  app.enableCors({
    origin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-provision-secret', 'x-contact-form', 'x-forwarded-host', 'x-forwarded-proto'],
    exposedHeaders: ['Set-Cookie', 'X-Request-ID'],
    maxAge: 86400,
  });

  app.use(cookieParser());
  // Express invokes middleware as a plain function, but `RequestIdMiddleware`
  // is an ES class (calling it without `new` throws), so hand Express a bound
  // instance instead of the class itself.
  const requestIdMiddleware = new RequestIdMiddleware();
  app.use((req: Request, res: Response, next: NextFunction) =>
    requestIdMiddleware.use(req, res, next),
  );
  const pinoLogger = app.get(PinoLogger);
  app.useGlobalFilters(new HttpErrorFilter(pinoLogger));
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  // The frontend calls `/api/...`; the proxies forward those paths verbatim.
  app.setGlobalPrefix('api');
}
