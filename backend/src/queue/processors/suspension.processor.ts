import { Inject, Injectable, Logger } from '@nestjs/common';
import { Job, Worker } from 'bullmq';
import { Temporal } from 'temporal-polyfill';

import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { ProviderSelectionService } from '../../lib/providers/provider-selection.service.js';
import { ProviderRuntimeService } from '../../lib/providers/provider-runtime.service.js';
import type { IVpsHypervisor } from '../../lib/providers/vps-hypervisor.interface.js';
import { VPS_HYPERVISOR } from '../../lib/providers/providers.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { createRedisConnection } from '../redis.connection.js';
import { QUEUE_NAMES, type SuspendServiceJob } from '../queue.types.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

/**
 * Suspends hosting accounts and VPS instances at their provider and mirrors
 * the status change locally. Providers are selected explicitly (or resolved
 * from the service's own provider binding) - never by taking `providers[0]`.
 */
@Injectable()
export class SuspensionProcessor {
  private readonly logger = new Logger(SuspensionProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providerSelection: ProviderSelectionService,
    private readonly providerRuntime: ProviderRuntimeService,
    @Inject(VPS_HYPERVISOR)
    private readonly vpsHypervisor: IVpsHypervisor,
    private readonly deadLetterProcessor: DeadLetterProcessor,
  ) {}

  createWorker(): Worker<SuspendServiceJob> {
    const worker = new Worker<SuspendServiceJob>(
      QUEUE_NAMES.SUSPENSION,
      async (job: Job<SuspendServiceJob>) => {
        const data = job.data;
        this.logger.log(
          `Suspending ${data.serviceType} service for ${data.username}: ${data.reason}`,
        );

        try {
          if (data.serviceType === 'hosting') {
            await this.suspendHosting(data);
          } else {
            await this.suspendVps(data);
          }
          if (data.suspensionJobId) {
            await this.prisma.orm.SuspensionJob.where({
              id: data.suspensionJobId,
            }).update({
              status: 'Completed',
              executedAt: Temporal.Now.instant(),
              providerRef: data.username,
              errorMessage: null,
            });
          }
          await this.prisma.orm.ServiceEvent.create({
            eventType: 'STATUS_CHANGED',
            title: `Service suspended (${data.serviceType})`,
            description: data.reason,
            severity: 'Warning',
            source: 'System',
            providerRef: data.username,
            metadata: {
              subscriptionId: data.subscriptionId ?? null,
              reason: data.reason,
            } as any,
          });
        } catch (error) {
          if (data.suspensionJobId) {
            try {
              await this.prisma.orm.SuspensionJob.where({
                id: data.suspensionJobId,
              }).update({
                status: 'Failed',
                attempts: job.attemptsMade + 1,
                lastAttemptAt: Temporal.Now.instant(),
                errorMessage: errorMessageForLog(error).slice(0, 500),
              });
            } catch {
              // Preserve the original provider error.
            }
          }
          try {
            await this.prisma.orm.ServiceEvent.create({
              eventType: 'PROVISIONING_FAILED',
              title: `Provider suspension failed (${data.serviceType})`,
              description: errorMessageForLog(error).slice(0, 200),
              severity: 'Error',
              source: 'System',
              providerRef: data.username,
              metadata: {
                subscriptionId: data.subscriptionId ?? null,
                reason: data.reason,
              } as any,
            });
          } catch {
            // Never mask original error
          }
          throw error;
        }

        this.logger.log(
          `Suspended ${data.serviceType} service for ${data.username}`,
        );
        return {
          suspended: true,
          username: data.username,
          serviceType: data.serviceType,
        };
      },
      {
        connection: createRedisConnection(),
        concurrency: 3,
      },
    );

    worker.on(
      'failed',
      async (job: Job<SuspendServiceJob> | undefined, error: Error) => {
        if (job && job.attemptsMade >= (job.opts.attempts ?? 5)) {
          this.logger.error(
            `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
          );
          await this.deadLetterProcessor.moveToDeadLetter(
            QUEUE_NAMES.SUSPENSION,
            job,
            error,
          );
        }
      },
    );

    return worker;
  }

  private async suspendHosting(data: SuspendServiceJob): Promise<void> {
    const subscriptionId = data.subscriptionId;
    const service =
      (subscriptionId
        ? await this.prisma.orm.HostingService.where({
            subscriptionId,
            providerRef: data.username,
          }).first()
        : null) ??
      (await this.prisma.orm.HostingService.where({
        providerRef: data.username,
      }).first());

    const providerId =
      service?.providerId ??
      (await this.providerSelection.selectProviderId('hosting'));

    await this.providerRuntime.suspendAccount(
      providerId,
      data.username,
      data.reason,
    );

    if (service) {
      await this.prisma.orm.HostingService.where({ id: service.id }).update({
        status: 'Suspended',
      });
    }
    if (service?.subscriptionId != null) {
      await this.prisma.orm.Subscription.where({
        id: service.subscriptionId,
      }).update({ status: 'Suspended', updatedAt: new Date() });
    }
  }

  private async suspendVps(data: SuspendServiceJob): Promise<void> {
    const vps =
      (await this.prisma.orm.VpsServer.where({ uuid: data.username }).first()) ??
      (await this.prisma.orm.VpsServer.where({
        hostname: data.username,
      }).first());
    const providerId =
      (await this.hasOnlineVpsProvider())
        ? await this.providerSelection.selectProviderId('vps')
        : null;
    if (providerId === null) {
      throw new Error('No healthy VPS provider is available for suspension.');
    }
    await this.vpsHypervisor.executePower(
      providerId,
      vps?.uuid ?? data.username,
      'stop',
    );
    if (vps) {
      await this.prisma.orm.VpsServer.where({ id: vps.id }).update({
        status: 'Suspended',
        powerState: 'Stopped',
        updatedAt: new Date(),
      });
    }
  }

  private async hasOnlineVpsProvider(): Promise<boolean> {
    try {
      await this.providerSelection.selectProvider('vps');
      return true;
    } catch {
      return false;
    }
  }
}
