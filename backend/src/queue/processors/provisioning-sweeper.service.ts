import { Injectable, Logger } from '@nestjs/common';
import type { Queue, Job } from 'bullmq';
import { Temporal } from 'temporal-polyfill';

import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  provisioningJobId,
  QueueProducerService,
} from '../queue.producers.js';
import { QUEUE_REGISTRY, type QueueRegistry } from '../queue.registry.js';
import { QUEUE_NAMES } from '../queue.types.js';
import { Inject } from '@nestjs/common';

const QUEUED_STALE_MS = 2 * 60_000;
const PROCESSING_STALE_MS = 15 * 60_000;

function millisOf(value: unknown, fallback: number): number {
  if (value && typeof value === 'object' && 'epochMilliseconds' in value) {
    const millis = Number((value as { epochMilliseconds: unknown }).epochMilliseconds);
    if (Number.isFinite(millis)) return millis;
  }
  const parsed = new Date(value as string | number | Date).getTime();
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Recovers provisioning work that the outbox committed but BullMQ did not
 * deliver (or a worker crashed while processing).
 *
 * The `ProvisioningJob` table is the source of truth. A row left `Queued`
 * without a live BullMQ job, or stuck in `Processing`, is re-dispatched with a
 * bumped `dispatchCount` so it gets a fresh BullMQ job id. Live waiting,
 * delayed or active jobs are left untouched.
 */
@Injectable()
export class ProvisioningSweeperService {
  private readonly logger = new Logger(ProvisioningSweeperService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queueProducer: QueueProducerService,
    @Inject(QUEUE_REGISTRY) private readonly queues: QueueRegistry,
  ) {}

  async sweep(now = Date.now()): Promise<{
    requeued: number;
    skipped: number;
  }> {
    let requeued = 0;
    let skipped = 0;

    const processing = await this.prisma.orm.ProvisioningJob.where({
      status: 'Processing',
    }).all();
    for (const job of processing) {
      const lastActivity = millisOf(
        job.lastDispatchAt ?? job.updatedAt,
        now,
      );
      if (now - lastActivity < PROCESSING_STALE_MS) continue;
      const dispatchCount = Number(job.dispatchCount ?? 0) + 1;
      await this.prisma.orm.ProvisioningJob.where({ id: job.id }).update({
        status: 'Queued',
        dispatchCount,
        lastDispatchAt: Temporal.Now.instant(),
        errorMessage:
          job.errorMessage ??
          'Requeued by sweeper after stale Processing state.',
      });
      await this.dispatch(job, dispatchCount);
      requeued += 1;
    }

    const queued = await this.prisma.orm.ProvisioningJob.where({
      status: 'Queued',
    }).all();
    for (const job of queued) {
      const lastDispatch = millisOf(
        job.lastDispatchAt ?? job.updatedAt,
        now,
      );
      if (now - lastDispatch < QUEUED_STALE_MS) continue;

      const dispatchCount = Number(job.dispatchCount ?? 0);
      const queueName =
        job.category === 'vps'
          ? QUEUE_NAMES.VPS_PROVISIONING
          : QUEUE_NAMES.HOSTING_PROVISIONING;
      const queue = this.queues.get(queueName);
      const live = await this.hasLiveJob(
        queue,
        provisioningJobId(job.orderId, dispatchCount),
      );
      if (live) {
        skipped += 1;
        continue;
      }

      const nextDispatch = dispatchCount + 1;
      await this.prisma.orm.ProvisioningJob.where({ id: job.id }).update({
        dispatchCount: nextDispatch,
        lastDispatchAt: Temporal.Now.instant(),
      });
      await this.dispatch(job, nextDispatch);
      requeued += 1;
    }

    if (requeued > 0) {
      this.logger.log(
        `Provisioning sweeper dispatched ${requeued} stuck job(s) (${skipped} live)`,
      );
    }
    return { requeued, skipped };
  }

  private async hasLiveJob(
    queue: Queue | undefined,
    jobId: string,
  ): Promise<boolean> {
    if (!queue) return false;
    const existing: Job | undefined = await queue.getJob(jobId);
    if (!existing) return false;
    try {
      const state = await existing.getState();
      return state === 'waiting' || state === 'active' || state === 'delayed' || state === 'prioritized';
    } catch (error) {
      this.logger.warn(
        `Could not inspect BullMQ job ${jobId}: ${errorMessageForLog(error)}`,
      );
      return false;
    }
  }

  private async dispatch(job: any, dispatchCount: number): Promise<void> {
    await this.queueProducer.enqueueProvisioning({
      provisioningJobId: job.id,
      orderId: job.orderId,
      category: job.category === 'vps' ? 'vps' : 'hosting',
      dispatchCount,
    });
  }
}
