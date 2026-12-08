import './load-env.js';
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';
import { configureApp } from './configure-app.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    rawBody: true, // keeps req.rawBody for the Chargily webhook signature
  });
  configureApp(app);
  await app.listen(process.env.PORT ?? 3001);
}
await bootstrap();
