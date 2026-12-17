import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { HttpErrorFilter } from './common/http-error.filter.js';
import { PinoLogger } from './common/pino-logger.js';
import { RequestIdMiddleware } from './common/request-id.middleware.js';
import { csrfCookieMiddleware } from './auth/csrf.js';

/**
 * HTTP settings that live outside the module graph, shared by `main.ts` and
 * the e2e tests (the testing app never runs `main.ts`).
 */
export function configureApp(app: INestApplication) {
  // Security headers via Helmet
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          connectSrc: ["'self'"],
          upgradeInsecureRequests: [],
        },
      },
      crossOriginEmbedderPolicy: false, // Disable for API compatibility
      crossOriginOpenerPolicy: { policy: 'same-origin' },
      crossOriginResourcePolicy: { policy: 'same-origin' },
      dnsPrefetchControl: { allow: false },
      frameguard: { action: 'deny' },
      hidePoweredBy: true,
      hsts: {
        maxAge: 31536000, // 1 year
        includeSubDomains: true,
        preload: true,
      },
      ieNoOpen: true,
      noSniff: true,
      permittedCrossDomainPolicies: { permittedPolicies: 'none' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      xssFilter: true,
    }),
  );

  // CORS - allow frontend origin with credentials (cookies)
  const allowedOrigins = [
    'http://localhost:3000',
    'http://localhost:3001',
    'https://virtanis.net',
    'https://www.virtanis.net',
  ];
  const envOrigins = process.env.CORS_ORIGIN?.split(',').map(s => s.trim()).filter(Boolean) ?? [];
  // Validate env origins - reject wildcards, only allow https in production
  const validatedEnvOrigins = envOrigins.filter(o => {
    if (o.includes('*')) return false;
    if (process.env.NODE_ENV === 'production' && !o.startsWith('https://')) return false;
    return true;
  });
  const originAllowlist = [...allowedOrigins, ...validatedEnvOrigins];
  
  app.enableCors({
    origin: (requestOrigin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      // Allow requests with no origin (mobile apps, curl, etc.) only in development
      if (!requestOrigin) {
        return callback(null, process.env.NODE_ENV !== 'production');
      }
      if (originAllowlist.includes(requestOrigin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-provision-secret', 'x-contact-form', 'x-forwarded-host', 'x-forwarded-proto', 'x-csrf-token'],
    exposedHeaders: ['Set-Cookie', 'X-Request-ID'],
    maxAge: 86400,
  });

  app.use(cookieParser());
  // CSRF cookie middleware - ensures CSRF token cookie exists on every response
  app.use(csrfCookieMiddleware());
  // Express invokes middleware as a plain function, but `RequestIdMiddleware`
  // is an ES class (calling it without `new` throws), so hand Express a bound
  // instance instead of the class itself.
  const requestIdMiddleware = new RequestIdMiddleware();
  app.use((req: Request, res: Response, next: NextFunction) =>
    requestIdMiddleware.use(req, res, next),
  );
  const pinoLogger = app.get(PinoLogger);
  app.useGlobalFilters(new HttpErrorFilter(pinoLogger));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // Strip unknown properties
      forbidNonWhitelisted: true, // Throw error on unknown properties
      transform: true, // Transform payload to DTO class instances
      transformOptions: {
        enableImplicitConversion: true, // Convert query params to correct types
      },
      validationError: {
        target: false, // Don't include the target object in error
        value: false, // Don't include the invalid value in error
      },
    }),
  );
  // The frontend calls `/api/...`; the proxies forward those paths verbatim.
  app.setGlobalPrefix('api');
}
