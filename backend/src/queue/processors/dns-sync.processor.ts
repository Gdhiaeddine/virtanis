import { Inject, Injectable, Logger } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { InjectQueue } from '@nestjs/bullmq';

import { QUEUE_NAMES, type DnsSyncJob } from '../queue.types.js';
import type { IDnsProvider } from '../../lib/providers/dns-provider.interface.js';
import { DNS_PROVIDER } from '../../lib/providers/providers.module.js';
import { createRedisConnection } from '../redis.connection.js';

@Injectable()
export class DnsSyncProcessor {
  private readonly logger = new Logger(DnsSyncProcessor.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.DNS_SYNC)
    private readonly queue: Queue,
    @Inject(DNS_PROVIDER)
    private readonly dnsProvider: IDnsProvider,
  ) {}

  /** Create a worker that processes DNS sync jobs */
  createWorker(): Worker<DnsSyncJob> {
    return new Worker<DnsSyncJob>(
      QUEUE_NAMES.DNS_SYNC,
      async (job: Job<DnsSyncJob>) => {
        const { action, domainName, type, name, value, ttl, priority } = job.data;
        this.logger.log(`DNS ${action} for ${domainName}: ${type} ${name} -> ${value}`);

        if (!this.dnsProvider.isConfigured) {
          this.logger.warn(`DNS provider ${this.dnsProvider.providerName} not configured, skipping`);
          return { skipped: true, reason: 'Provider not configured' };
        }

        if (action === 'upsert') {
          await this.dnsProvider.upsertRecord({ domainName, type: type as any, name, value, ttl, priority });
        } else {
          await this.dnsProvider.deleteRecord({ domainName, type: type as any, name, value, ttl, priority });
        }

        this.logger.log(`DNS ${action} completed for ${domainName}`);
        return { success: true, action, domainName };
      },
      {
        connection: createRedisConnection(),
        concurrency: 10,
      },
    );
  }

  /** Enqueue a DNS sync job */
  async scheduleSync(data: DnsSyncJob): Promise<void> {
    await this.queue.add('dns-sync', data, {
      jobId: `dns-${data.action}-${data.domainName}-${data.name}`,
    });
  }
}