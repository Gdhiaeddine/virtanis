import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Job, Worker } from 'bullmq';
import { Temporal } from 'temporal-polyfill';

import { errorMessageForLog } from '../../common/log-sanitizer.js';
import { ProviderRuntimeService } from '../../lib/providers/provider-runtime.service.js';
import { VPS_HYPERVISOR } from '../../lib/providers/providers.module.js';
import type { IVpsHypervisor } from '../../lib/providers/vps-hypervisor.interface.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { createRedisConnection } from '../redis.connection.js';
import {
  QUEUE_NAMES,
  type UsageSynchronizationJob,
} from '../queue.types.js';
import { DeadLetterProcessor } from './dead-letter.processor.js';

/**
 * Pulls usage counters from the provider holding a hosting account and writes
 * them to `ServiceUsage` (history) and the subscription counters used by the
 * customer dashboard. Provider calls only happen for services that are bound
 * to a provider account ref, so no unconfigured provider is contacted.
 */
@Injectable()
export class UsageSynchronizationProcessor {
  private readonly logger = new Logger(UsageSynchronizationProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providerRuntime: ProviderRuntimeService,
    private readonly deadLetterProcessor: DeadLetterProcessor,
    @Optional() @Inject(VPS_HYPERVISOR) private readonly vpsHypervisor?: IVpsHypervisor,
  ) {}

  createWorker(): Worker<UsageSynchronizationJob> {
    const worker = new Worker<UsageSynchronizationJob>(
      QUEUE_NAMES.USAGE_SYNCHRONIZATION,
      async (job: Job<UsageSynchronizationJob>) => {
        if (job.data.kind === 'sync_service') {
          return this.syncService(job.data.serviceId);
        }
        return this.sweep();
      },
      {
        connection: createRedisConnection(),
        concurrency: 5,
      },
    );

    worker.on(
      'failed',
      async (job: Job<UsageSynchronizationJob> | undefined, error: Error) => {
        if (job && job.attemptsMade >= (job.opts.attempts ?? 3)) {
          this.logger.error(
            `Job ${job.id} failed permanently after ${job.attemptsMade} attempts: ${errorMessageForLog(error)}`,
          );
          await this.deadLetterProcessor.moveToDeadLetter(
            QUEUE_NAMES.USAGE_SYNCHRONIZATION,
            job,
            error,
          );
        }
      },
    );

    return worker;
  }

  private async syncService(serviceId: string): Promise<Record<string, unknown>> {
    let service = await this.prisma.orm.HostingService.where({
      id: serviceId,
    }).first();
    if (!service) {
      const subscription = await this.prisma.orm.Subscription.where({
        uuid: serviceId,
      }).first();
      if (subscription) {
        service = await this.prisma.orm.HostingService.where({
          subscriptionId: subscription.id,
        }).first();
      }
    }
    if (!service || !service.providerId || !service.providerRef) {
      return { synced: false, serviceId, reason: 'service_not_bound' };
    }

    const subscription = await this.prisma.orm.Subscription.where({
      id: service.subscriptionId,
    }).first();
    const domain = service.name || subscription?.domain || '';
    const snapshot = await this.providerRuntime.getUsage(
      service.providerId,
      service.providerRef,
      domain,
    );

    const recordedAt = Temporal.Now.instant();
    for (const metric of snapshot.metrics) {
      if (!metric.available || metric.value === null) continue;
      try {
        await this.prisma.orm.ServiceUsage.create({
          serviceId: service.id,
          metric: metric.metric,
          value: metric.value,
          unit: metric.unit,
          available: true,
          source: metric.source ?? snapshot.source,
          recordedAt,
        });
      } catch (error) {
        this.logger.warn(
          `Could not persist usage metric ${metric.metric} for service ${service.id}: ${errorMessageForLog(error)}`,
        );
      }
    }

    if (subscription) {
      const metrics = new Map(
        snapshot.metrics
          .filter((metric) => metric.available && metric.value !== null)
          .map((metric) => [metric.metric, Number(metric.value)]),
      );
      const updates: Record<string, unknown> = {};
      const diskUsed = metrics.get('disk_used_gb');
      const bandwidthUsed = metrics.get('bandwidth_used_gb');
      if (diskUsed !== undefined) updates.diskUsedGb = diskUsed;
      if (bandwidthUsed !== undefined) updates.trafficUsedGb = bandwidthUsed;
      if (Object.keys(updates).length > 0) {
        updates.updatedAt = new Date();
        await this.prisma.orm.Subscription.where({ id: subscription.id }).update(
          updates,
        );
      }
    }

    return {
      synced: true,
      serviceId: service.id,
      metrics: snapshot.metrics.length,
    };
  }

  private async sweep(): Promise<{
    checked: number;
    synced: number;
    errors: number;
  }> {
    const services = await this.prisma.orm.HostingService.where({
      status: 'Active',
    }).all();
    let checked = 0;
    let synced = 0;
    let errors = 0;
    for (const service of services) {
      if (!service.providerId || !service.providerRef) continue;
      checked += 1;
      try {
        const result = await this.syncService(service.id);
        if (result.synced) synced += 1;
      } catch (error) {
        errors += 1;
        this.logger.warn(
          `Usage sync failed for service ${service.id}: ${errorMessageForLog(error)}`,
        );
      }
    }
    if (this.vpsHypervisor?.isConfigured && this.vpsHypervisor.capabilities.ipSync) {
      const vpsList = await this.prisma.orm.VpsServer.where({
        status: 'Active',
      }).all();
      for (const vps of vpsList) {
        checked += 1;
        try {
          const vpsSync = await this.vpsHypervisor.syncInstance(1, vps.uuid);
          const mon = this.vpsHypervisor.capabilities.monitoring
            ? await this.vpsHypervisor.getMonitoring(1, vps.uuid)
            : null;
          await this.prisma.orm.VpsServer.where({ id: vps.id }).update({
            publicIp: vpsSync.publicIp || vps.publicIp,
            powerState: vpsSync.powerState,
            ...(mon?.cpuPercent !== null && mon?.cpuPercent !== undefined
              ? { cpuPercent: mon.cpuPercent }
              : {}),
            ...(mon?.ramPercent !== null && mon?.ramPercent !== undefined
              ? { ramPercent: mon.ramPercent }
              : {}),
            updatedAt: new Date(),
          });
          synced += 1;
        } catch (error) {
          errors += 1;
          this.logger.warn(
            `VPS sync failed for ${vps.uuid}: ${errorMessageForLog(error)}`,
          );
        }
      }
    }

    return { checked, synced, errors };
  }
}
