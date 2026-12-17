import { Injectable, Logger } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { InjectQueue } from '@nestjs/bullmq';

import { QUEUE_NAMES, type ProvisionServiceJob } from '../queue.types.js';
import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { ProvisionService } from '../../provision/provision.service.js';
import { createRedisConnection } from '../redis.connection.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

@Injectable()
export class ProvisionServiceProcessor {
  private readonly logger = new Logger(ProvisionServiceProcessor.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.PROVISION_SERVICES)
    private readonly queue: Queue,
    private readonly provisionService: ProvisionService,
    private readonly deadLetterProcessor: DeadLetterProcessor,
  ) {}

  /** Create a worker that processes provision service jobs */
  createWorker(): Worker<ProvisionServiceJob> {
    const worker = new Worker<ProvisionServiceJob>(
      QUEUE_NAMES.PROVISION_SERVICES,
      async (job: Job<ProvisionServiceJob>) => {
        this.logger.log(`Provisioning order ${job.data.orderId} (${job.data.planName})`);

        const result = await this.provisionService.provisionPaidOrder({
          orderId: job.data.orderId,
          email: job.data.email,
          fullName: job.data.fullName,
          planId: job.data.planId,
          planName: job.data.planName,
          category: job.data.category,
          domainName: job.data.domainName,
          totalAmountDzd: job.data.totalAmountDzd,
          paymentMethod: job.data.paymentMethod,
        });

        this.logger.log(`Provisioned order ${job.data.orderId} as ${result.serviceId}`);
        return result;
      },
      {
        connection: createRedisConnection(),
        concurrency: 2,
        limiter: { max: 5, duration: 60000 }, // Max 5 provisions/minute
      },
    );

    // Handle permanent failures - move to DLQ after all retries exhausted
    worker.on('failed', async (job: Job<ProvisionServiceJob> | undefined, error: Error) => {
      if (job && job.attemptsMade >= (job.opts.attempts ?? 5)) {
        this.logger.error(
          `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
        );
        await this.deadLetterProcessor.moveToDeadLetter(
          QUEUE_NAMES.PROVISION_SERVICES,
          job,
          error,
        );
      }
    });

    return worker;
  }

  /** Enqueue a provision service job */
  async scheduleProvision(data: ProvisionServiceJob): Promise<void> {
    await this.queue.add('provision-service', data, {
      jobId: `provision-${data.orderId}`,
      attempts: 5,
      backoff: {
        type: 'exponential',
        delay: 10000,
      },
    });
  }
}