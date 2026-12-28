import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckResult,
  HealthCheckService,
} from '@nestjs/terminus';
import { Public } from '../auth/public.decorator.js';
import { Throttle } from '@nestjs/throttler';
import { DatabaseHealthIndicator } from './indicators/database.health.js';
import { RedisHealthIndicator } from './indicators/redis.health.js';
import { WorkerHealthIndicator } from './indicators/worker.health.js';
import { ProvidersHealthIndicator } from './indicators/providers.health.js';
import { EmailHealthIndicator } from './indicators/email.health.js';
import { WebhookHealthIndicator } from './indicators/webhook.health.js';

/**
 * Probes never carry a session cookie, so every route here is public; the
 * guards still run, they just skip authentication for these paths.
 */
@Public()
@Throttle({ short: { limit: 100, ttl: 60000 } }) // 100 requests per minute per IP
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: DatabaseHealthIndicator,
    private readonly redis: RedisHealthIndicator,
    private readonly worker: WorkerHealthIndicator,
    private readonly providers: ProvidersHealthIndicator,
    private readonly email: EmailHealthIndicator,
    private readonly webhook: WebhookHealthIndicator,
  ) {}

  /**
   * Liveness probe - basic health check
   * Returns 200 if the application is running
   */
  @Get('live')
  @HealthCheck()
  live(): Promise<HealthCheckResult> {
    return this.health.check([]);
  }

  /**
   * Readiness probe - checks all dependencies
   * Returns 200 if all dependencies are healthy, 503 otherwise
   */
  @Get('ready')
  @HealthCheck()
  ready(): Promise<HealthCheckResult> {
    return this.health.check([
      () => this.db.isHealthy('database'),
      () => this.redis.isHealthy('redis'),
      () => this.worker.isHealthy('worker'),
      () => this.providers.isHealthy('providers'),
    ]);
  }

  /**
   * Startup probe - checks if the application has started successfully
   */
  @Get('startup')
  @HealthCheck()
  startup(): Promise<HealthCheckResult> {
    return this.health.check([
      () => this.db.isHealthy('database'),
    ]);
  }

  /**
   * Detailed health check with all indicators
   * Useful for monitoring dashboards
   */
  @Get()
  @HealthCheck()
  check(): Promise<HealthCheckResult> {
    return this.health.check([
      () => this.db.isHealthy('database'),
      () => this.redis.isHealthy('redis'),
      () => this.worker.isHealthy('worker'),
      () => this.providers.isHealthy('providers'),
      () => this.email.isHealthy('email'),
      () => this.webhook.isHealthy('webhook'),
    ]);
  }

  /**
   * Quick health check for load balancers
   * Returns minimal response for fast checks
   */
  @Get('ping')
  ping(): { status: string; timestamp: string } {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}