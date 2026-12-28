import { Injectable } from '@nestjs/common';
import { HealthCheckAttempt, HealthIndicatorService } from '@nestjs/terminus';

@Injectable()
export class WebhookHealthIndicator {
  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
  ) {}

  isHealthy(key: string): HealthCheckAttempt {
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        const secretConfigured = Boolean(
          process.env.CHARGILY_SECRET_KEY?.trim(),
        );
        const mode = process.env.CHARGILY_MODE?.trim() || 'test';
        return {
          endpoint: '/api/webhooks/chargily',
          configured: secretConfigured,
          mode,
        };
      })
      .withSuccessData((data) => data)
      .withTimeout('2s');
  }
}
