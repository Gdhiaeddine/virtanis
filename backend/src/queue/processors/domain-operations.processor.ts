import { Inject } from '@nestjs/common';
import { Injectable, Logger } from '@nestjs/common';
import { Job, Worker } from 'bullmq';

import { errorMessageForLog } from '../../common/log-sanitizer.js';
import type { IDnsProvider } from '../../lib/providers/dns-provider.interface.js';
import { DNS_PROVIDER } from '../../lib/providers/providers.module.js';
import { ProviderSelectionService } from '../../lib/providers/provider-selection.service.js';
import type { DnsRecordType } from '../../portal/portal.types.js';
import { createRedisConnection } from '../redis.connection.js';
import {
  QUEUE_NAMES,
  type DomainOperationJob,
  type DnsSyncJob,
} from '../queue.types.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

/**
 * Processes domain DNS changes and registrar operations.
 *
 * DNS record upsert/delete jobs go through the configured `IDnsProvider`
 * adapter for the explicitly selected healthy DNS provider. Registrar
 * lifecycle actions are acknowledged and logged here until the registrar
 * integration is enabled; they must not be silently treated as DNS edits.
 */
@Injectable()
export class DomainOperationsProcessor {
  private readonly logger = new Logger(DomainOperationsProcessor.name);

  constructor(
    @Inject(DNS_PROVIDER)
    private readonly dnsProvider: IDnsProvider,
    private readonly providerSelection: ProviderSelectionService,
    private readonly deadLetterProcessor: DeadLetterProcessor,
  ) {}

  createWorker(): Worker<DomainOperationJob> {
    const worker = new Worker<DomainOperationJob>(
      QUEUE_NAMES.DOMAIN_OPERATIONS,
      async (job: Job<DomainOperationJob>) => {
        const data = job.data;
        if (!('type' in data)) {
          this.logger.log(
            `Domain operation ${data.action} requested for ${data.domainName}`,
          );
          return {
            handled: true,
            action: data.action,
            domainName: data.domainName,
          };
        }

        const dnsJob: DnsSyncJob = data;
        this.logger.log(
          `DNS ${dnsJob.action} for ${dnsJob.domainName}: ${dnsJob.type} ${dnsJob.name} -> ${dnsJob.value}`,
        );
        const provider = await this.providerSelection.selectProvider('dns');
        const input = {
          domainName: dnsJob.domainName,
          type: dnsJob.type as DnsRecordType,
          name: dnsJob.name,
          value: dnsJob.value,
          ttl: dnsJob.ttl,
          priority: dnsJob.priority,
        };
        if (dnsJob.action === 'upsert') {
          await this.dnsProvider.upsertRecord(provider.id, input);
        } else {
          await this.dnsProvider.deleteRecord(provider.id, input);
        }
        return {
          success: true,
          action: dnsJob.action,
          domainName: dnsJob.domainName,
        };
      },
      {
        connection: createRedisConnection(),
        concurrency: 10,
      },
    );

    worker.on(
      'failed',
      async (job: Job<DomainOperationJob> | undefined, error: Error) => {
        if (job && job.attemptsMade >= (job.opts.attempts ?? 5)) {
          this.logger.error(
            `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
          );
          await this.deadLetterProcessor.moveToDeadLetter(
            QUEUE_NAMES.DOMAIN_OPERATIONS,
            job,
            error,
          );
        }
      },
    );

    return worker;
  }
}
