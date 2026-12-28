import { Injectable } from '@nestjs/common';
import { HealthCheckAttempt, HealthIndicatorService } from '@nestjs/terminus';

@Injectable()
export class EmailHealthIndicator {
  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
  ) {}

  isHealthy(key: string): HealthCheckAttempt {
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        const apiKey = process.env.BREVO_API_KEY?.trim();
        if (!apiKey) {
          return {
            configured: false,
            provider: 'brevo',
            fromEmail:
              process.env.BREVO_FROM_EMAIL?.trim() || 'onboarding@virtanis.net',
          };
        }

        try {
          const res = await fetch('https://api.brevo.com/v3/account', {
            method: 'GET',
            headers: {
              accept: 'application/json',
              'api-key': apiKey,
            },
          });
          if (!res.ok) {
            throw new Error(`Brevo API returned HTTP ${res.status}`);
          }
          return {
            configured: true,
            reachable: true,
            provider: 'brevo',
          };
        } catch (err) {
          throw new Error(
            err instanceof Error ? err.message : 'Brevo API unreachable',
          );
        }
      })
      .withSuccessData((data) => data)
      .withTimeout('3s');
  }
}
