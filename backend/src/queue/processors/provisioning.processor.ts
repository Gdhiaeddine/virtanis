import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job, Queue, Worker } from 'bullmq';

import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { ProvisionService } from '../../provision/provision.service.js';
import { createRedisConnection } from '../redis.connection.js';
import {
  QUEUE_NAMES,
  type PrimaryQueueName,
  type ProvisioningWorkflowJob,
} from '../queue.types.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

/**
 * Consumes the hosting-provisioning and vps-provisioning queues.
 *
 * The two queues share one execution path: the `ProvisioningJob` row carries
 * the order/category, and `ProvisionService.processProvisioningJob()` resumes
 * from the last persisted step. The queue name only controls ordering and
 * isolation between hosting and VPS workloads.
 */
@Injectable()
export class ProvisioningProcessor {
  private readonly logger = new Logger(ProvisioningProcessor.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.HOSTING_PROVISIONING)
    private readonly hostingQueue: Queue<ProvisioningWorkflowJob>,
    @InjectQueue(QUEUE_NAMES.VPS_PROVISIONING)
    private readonly vpsQueue: Queue<ProvisioningWorkflowJob>,
    private readonly provisionService: ProvisionService,
    private readonly deadLetterProcessor: DeadLetterProcessor,
  ) {}

  createWorkers(): Worker<ProvisioningWorkflowJob>[] {
    return [
      this.createWorker(QUEUE_NAMES.HOSTING_PROVISIONING),
      this.createWorker(QUEUE_NAMES.VPS_PROVISIONING),
    ];
  }

  private createWorker(
    queueName: PrimaryQueueName,
  ): Worker<ProvisioningWorkflowJob> {
    const worker = new Worker<ProvisioningWorkflowJob>(
      queueName,
      async (job: Job<ProvisioningWorkflowJob>) => {
        this.logger.log(
          `Provisioning job ${job.data.provisioningJobId} for order ${job.data.orderId} ` +
            `(dispatch ${job.data.dispatchCount})`,
        );

        // A cancelled job must not touch the provider or mutate the order.
        const stored = await this.provisionService.getJobStatus(
          job.data.provisioningJobId,
        );
        if (stored === 'Cancelled') {
          this.logger.log(
            `Provisioning job ${job.data.provisioningJobId} is cancelled; skipping.`,
          );
          return { skipped: true, reason: 'cancelled' };
        }

        const result = await this.provisionService.processProvisioningJob(
          job.data,
        );
        if ('skipped' in result) {
          this.logger.log(
            `Provisioning job ${job.data.provisioningJobId} skipped: ${result.reason}`,
          );
        } else {
          this.logger.log(
            `Provisioned order ${job.data.orderId} as service ${result.serviceId}`,
          );
        }
        return result;
      },
      {
        connection: createRedisConnection(),
        concurrency: 2,
        limiter: { max: 5, duration: 60_000 },
      },
    );

    worker.on(
      'failed',
      async (
        job: Job<ProvisioningWorkflowJob> | undefined,
        error: Error,
      ) => {
        if (job && job.attemptsMade >= (job.opts.attempts ?? 5)) {
          this.logger.error(
            `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
          );
          await this.deadLetterProcessor.moveToDeadLetter(
            queueName,
            job,
            error,
          );
        }
      },
    );

    return worker;
  }
}
