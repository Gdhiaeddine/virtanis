import './load-env.js';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule, ObserveInstrument } from './app.module.js';
import { configureApp } from './configure-app.js';
import { PinoLogger } from './common/pino-logger.js';
import { HttpLoggingInterceptor } from './common/http-logging.interceptor.js';

async function bootstrap() {
  const pinoLogger = new PinoLogger();
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    rawBody: true, // keeps req.rawBody for the Chargily webhook signature
    logger: pinoLogger,
  });
  app.useGlobalInterceptors(new HttpLoggingInterceptor(pinoLogger));

  // OpenAPI / Swagger documentation (setup before global prefix)
  const config = new DocumentBuilder()
    .setTitle('Virtanis Hosting API')
    .setDescription('Backend API for Virtanis hosting platform - customer portal, admin panel, provisioning, and webhooks')
    .setVersion('1.0.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'virtanis_session',
    )
    .addCookieAuth('virtanis_session')
    .addTag('auth', 'Authentication endpoints (login, register, logout, me)')
    .addTag('portal', 'Customer portal: services, domains, VPS, tickets, invoices')
    .addTag('admin', 'Admin panel: dashboard, customers, services, tickets, orders, provisioning')
    .addTag('provision', 'Service provisioning (web hosting, VPS)')
    .addTag('domains', 'Domain management (check availability, register, DNS)')
    .addTag('tickets', 'Support tickets')
    .addTag('invoices', 'Invoices and billing')
    .addTag('webhooks', 'Payment webhooks (Chargily)')
    .addTag('status', 'Health check')
    .addTag('cron', 'Scheduled tasks')
    .addServer('http://localhost:3001', 'Local development')
    .addServer('https://api.virtanis.net', 'Production')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      filter: true,
      showExtensions: true,
      showCommonExtensions: true,
    },
    customSiteTitle: 'Virtanis API Documentation',
    customfavIcon: '/favicon.ico',
  });

  configureApp(app);

  await app.listen(process.env.PORT ?? 3001);
}
await bootstrap();
