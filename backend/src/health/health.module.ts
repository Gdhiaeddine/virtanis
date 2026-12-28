import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { HealthController } from './health.controller.js';
import { DatabaseHealthIndicator } from './indicators/database.health.js';
import { RedisHealthIndicator } from './indicators/redis.health.js';
import { WorkerHealthIndicator } from './indicators/worker.health.js';
import { ProvidersHealthIndicator } from './indicators/providers.health.js';
import { EmailHealthIndicator } from './indicators/email.health.js';
import { WebhookHealthIndicator } from './indicators/webhook.health.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { ProvidersModule } from '../lib/providers/providers.module.js';

@Module({
  imports: [
    TerminusModule,
    PrismaModule,
    QueueModule,
    ProvidersModule,
  ],
  controllers: [HealthController],
  providers: [
    DatabaseHealthIndicator,
    RedisHealthIndicator,
    WorkerHealthIndicator,
    ProvidersHealthIndicator,
    EmailHealthIndicator,
    WebhookHealthIndicator,
  ],
})
export class HealthModule {}