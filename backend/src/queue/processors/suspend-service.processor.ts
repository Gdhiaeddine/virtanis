import { Inject, Injectable, Logger } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { InjectQueue } from '@nestjs/bullmq';

import { QUEUE_NAMES, type SuspendServiceJob } from '../queue.types.js';
import type { IHostingPanel } from '../../lib/providers/hosting-panel.interface.js';
import type { IVpsHypervisor } from '../../lib/providers/vps-hypervisor.interface.js';
import {
  HOSTING_PANEL,
  VPS_HYPERVISOR,
} from '../../lib/providers/providers.module.js';
import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { createRedisConnection } from '../redis.connection.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class SuspendServiceProcessor {
  private readonly logger = new Logger(SuspendServiceProcessor.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.SUSPEND_SERVICES)
    private readonly queue: Queue,
    @Inject(VPS_HYPERVISOR)
    private readonly vpsHypervisor: IVpsHypervisor,
    @Inject(HOSTING_PANEL)
    private readonly hostingPanel: IHostingPanel,
    private readonly prisma: PrismaService,
    private readonly deadLetterProcessor: DeadLetterProcessor,
  ) {}

  private async getHostingProviderId(): Promise<number> {
    const providers = await this.prisma.orm.HostingProvider.where({
      connectionStatus: 'Online',
    }).all();
    const hostingProviders = providers.filter(p => p.type === 'Web Hosting Panel' || p.type === 'Shared Web');
    return hostingProviders[0]?.id ?? 1;
  }

  private async getVpsProviderId(): Promise<number> {
    const providers = await this.prisma.orm.HostingProvider.where({
      connectionStatus: 'Online',
    }).all();
    const vpsProviders = providers.filter(p => p.type === 'KVM / Cloud' || p.type === 'VPS');
    return vpsProviders[0]?.id ?? 1;
  }

  /** Create a worker that processes suspend service jobs */
  createWorker(): Worker<SuspendServiceJob> {
    const worker = new Worker<SuspendServiceJob>(
      QUEUE_NAMES.SUSPEND_SERVICES,
      async (job: Job<SuspendServiceJob>) => {
        const { username, serviceType, reason } = job.data;
        this.logger.log(`Suspending ${serviceType} service for ${username}: ${reason}`);

        if (serviceType === 'hosting') {
          const hostingProviderId = await this.getHostingProviderId();
          await this.hostingPanel.suspendAccount(hostingProviderId, username);
        } else if (serviceType === 'vps') {
          const vpsProviderId = await this.getVpsProviderId();
          await this.vpsHypervisor.executePower(vpsProviderId, username, 'stop');
        }

        this.logger.log(`Suspended ${serviceType} service for ${username}`);
        return { suspended: true, username, serviceType };
      },
      {
        connection: createRedisConnection(),
        concurrency: 3,
      },
    );

    // Handle permanent failures - move to DLQ after all retries exhausted
    worker.on('failed', async (job: Job<SuspendServiceJob> | undefined, error: Error) => {
      if (job && job.attemptsMade >= (job.opts.attempts ?? 3)) {
        this.logger.error(
          `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
        );
        await this.deadLetterProcessor.moveToDeadLetter(
          QUEUE_NAMES.SUSPEND_SERVICES,
          job,
          error,
        );
      }
    });

    return worker;
  }

  /** Enqueue a suspend service job */
  async scheduleSuspend(data: SuspendServiceJob): Promise<void> {
    await this.queue.add('suspend-service', data, {
      jobId: `suspend-${data.serviceType}-${data.username}`,
    });
  }
}