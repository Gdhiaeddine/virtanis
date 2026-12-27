import { Injectable, Logger } from '@nestjs/common';
import { Job, Worker } from 'bullmq';

import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { ProviderRuntimeService } from '../../lib/providers/provider-runtime.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { createRedisConnection } from '../redis.connection.js';
import {
  QUEUE_NAMES,
  type ProviderHealthCheckJob,
} from '../queue.types.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

/**
 * Probes provider connectivity/API health through `ProviderRuntimeService`,
 * which records `connectionStatus`/`apiStatus` on the provider row.
 */
@Injectable()
export class ProviderHealthChecksProcessor {
  private readonly logger = new Logger(ProviderHealthChecksProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providerRuntime: ProviderRuntimeService,
    private readonly deadLetterProcessor: DeadLetterProcessor,
  ) {}

  createWorker(): Worker<ProviderHealthCheckJob> {
    const worker = new Worker<ProviderHealthCheckJob>(
      QUEUE_NAMES.PROVIDER_HEALTH_CHECKS,
      async (job: Job<ProviderHealthCheckJob>) => {
        if (job.data.kind === 'check_provider') {
          return this.checkProvider(job.data.providerId);
        }
        return this.checkAll();
      },
      {
        connection: createRedisConnection(),
        concurrency: 2,
      },
    );

    worker.on(
      'failed',
      async (job: Job<ProviderHealthCheckJob> | undefined, error: Error) => {
        if (job && job.attemptsMade >= (job.opts.attempts ?? 3)) {
          this.logger.error(
            `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
          );
          await this.deadLetterProcessor.moveToDeadLetter(
            QUEUE_NAMES.PROVIDER_HEALTH_CHECKS,
            job,
            error,
          );
        }
      },
    );

    return worker;
  }

  private async checkAll(): Promise<{
    checked: number;
    healthy: number;
    unhealthy: number;
  }> {
    const providers = await this.prisma.orm.HostingProvider.where({}).all();
    let healthy = 0;
    let unhealthy = 0;
    for (const provider of providers) {
      const result = await this.checkProvider(provider.id);
      if (result.healthy) healthy += 1;
      else unhealthy += 1;
    }
    return { checked: providers.length, healthy, unhealthy };
  }

  private async checkProvider(
    providerId: number,
  ): Promise<{ providerId: number; healthy: boolean; error?: string }> {
    try {
      await this.providerRuntime.testConnection(providerId);
      return { providerId, healthy: true };
    } catch (error) {
      const message = errorMessageForLog(error);
      this.logger.warn(
        `Provider ${providerId} health check failed: ${message}`,
      );
      return { providerId, healthy: false, error: message };
    }
  }
}
