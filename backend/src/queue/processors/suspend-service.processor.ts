import { Inject, Injectable, Logger } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { InjectQueue } from '@nestjs/bullmq';

import { QUEUE_NAMES, type SuspendServiceJob } from '../queue.types.js';
import { suspendHostingAccount } from '../../lib/providers/hosting-panel.js';
import type { IVpsHypervisor } from '../../lib/providers/vps-hypervisor.interface.js';
import { VPS_HYPERVISOR } from '../../lib/providers/providers.module.js';
import { createRedisConnection } from '../redis.connection.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

@Injectable()
export class SuspendServiceProcessor {
  private readonly logger = new Logger(SuspendServiceProcessor.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.SUSPEND_SERVICES)
    private readonly queue: Queue,
    @Inject(VPS_HYPERVISOR)
    private readonly vpsHypervisor: IVpsHypervisor,
    private readonly deadLetterProcessor: DeadLetterProcessor,
  ) {}

  /** Create a worker that processes suspend service jobs */
  createWorker(): Worker<SuspendServiceJob> {
    const worker = new Worker<SuspendServiceJob>(
      QUEUE_NAMES.SUSPEND_SERVICES,
      async (job: Job<SuspendServiceJob>) => {
        const { username, serviceType, reason } = job.data;
        this.logger.log(`Suspending ${serviceType} service for ${username}: ${reason}`);

        if (serviceType === 'hosting') {
          await suspendHostingAccount(username);
        } else if (serviceType === 'vps') {
          await this.vpsHypervisor.executePower(username, 'stop');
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
          `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${error.message}`,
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