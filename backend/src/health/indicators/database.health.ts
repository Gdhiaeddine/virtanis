import { Injectable } from '@nestjs/common';
import { HealthIndicatorService, HealthCheckAttempt } from '@nestjs/terminus';
import { PrismaService } from '../../prisma/prisma.service.js';
import { isPostgres } from '../../prisma/db.js';

@Injectable()
export class DatabaseHealthIndicator {
  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    private readonly prisma: PrismaService,
  ) {}

  isHealthy(key: string): HealthCheckAttempt {
    // The timeout keeps a wedged database from hanging the whole probe.
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        await this.prisma.orm.User.select('id').first();
      })
      // Explicit success data: Terminus deprecates using the value the attempt
      // function returns.
      .withSuccessData({ type: isPostgres ? 'postgres' : 'sqlite', connection: 'active' })
      .withTimeout('2s');
  }
}