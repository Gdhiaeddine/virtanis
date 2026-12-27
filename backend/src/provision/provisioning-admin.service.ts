import crypto from 'node:crypto';
import { Temporal } from 'temporal-polyfill';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { QueueProducerService } from '../queue/queue.producers.js';
import { ProviderRuntimeService } from '../lib/providers/provider-runtime.service.js';

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof (value as { epochMilliseconds?: unknown }).epochMilliseconds === 'number') {
    return new Date(Number((value as { epochMilliseconds: number }).epochMilliseconds));
  }
  return new Date(value as string | number);
}

function toInstant(value: Date | number): Temporal.Instant {
  const ms = value instanceof Date ? value.getTime() : value;
  return Temporal.Instant.fromEpochMilliseconds(ms);
}

export interface ListProvisioningJobsFilter {
  status?: string;
  orderId?: string;
  category?: 'web' | 'vps';
  limit?: number;
  offset?: number;
}

export interface ProvisioningJobSummary {
  id: number;
  externalId: string | null;
  orderId: string;
  customerName: string;
  serviceName: string;
  providerName: string;
  operation: string;
  status: string;
  attempts: number;
  category: string;
  planId: string;
  domainName: string;
  errorMessage: string | null;
  providerResponse: string | null;
  currentStep: string | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}

export interface ProvisioningJobDetail extends ProvisioningJobSummary {
  providerId: number | null;
  providerRef: string | null;
  amountDzd: number;
  paymentMethod: string;
  dispatchCount: number;
  lastDispatchAt: Date | null;
}

export interface ProvisioningAttemptSummary {
  id: string;
  attemptNumber: number;
  status: string;
  startedAt: Date;
  completedAt: Date | null;
  durationMs: number | null;
  errorMessage: string | null;
}

@Injectable()
export class ProvisioningAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queueProducer: QueueProducerService,
    private readonly providerRuntime: ProviderRuntimeService,
  ) {}

  async listJobs(filter: ListProvisioningJobsFilter = {}): Promise<{
    jobs: ProvisioningJobSummary[];
    total: number;
  }> {
    const limit = Math.min(Math.max(filter.limit ?? 50, 1), 200);
    const offset = Math.max(filter.offset ?? 0, 0);

    const where: Record<string, unknown> = {};
    if (filter.status) where.status = filter.status;
    if (filter.category) where.category = filter.category;
    if (filter.orderId) where.orderId = filter.orderId;

    const all = await this.prisma.orm.ProvisioningJob.where(where).all();
    all.sort(
      (a: any, b: any) =>
        new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
    );
    const total = all.length;
    const jobs = all.slice(offset, offset + limit).map((row: any) => ({
      id: row.id,
      externalId: row.externalId ?? null,
      orderId: row.orderId,
      customerName: row.customerName,
      serviceName: row.serviceName,
      providerName: row.providerName,
      operation: row.operation,
      status: row.status,
      attempts: row.attempts,
      category: row.category,
      planId: row.planId,
      domainName: row.domainName,
      errorMessage: row.errorMessage ?? null,
      providerResponse: row.providerResponse ?? null,
      currentStep: row.currentStep ?? null,
      createdAt: toDate(row.createdAt) ?? new Date(),
      updatedAt: toDate(row.updatedAt) ?? new Date(),
      completedAt: toDate(row.completedAt),
    }));

    return { jobs, total };
  }

  async getJob(id: number): Promise<ProvisioningJobDetail | null> {
    const row = await this.prisma.orm.ProvisioningJob.where({ id }).first();
    if (!row) return null;

    return {
      id: row.id,
      externalId: row.externalId ?? null,
      orderId: row.orderId,
      customerName: row.customerName,
      serviceName: row.serviceName,
      providerName: row.providerName,
      operation: row.operation,
      status: row.status,
      attempts: row.attempts,
      category: row.category,
      planId: row.planId,
      domainName: row.domainName,
      errorMessage: row.errorMessage ?? null,
      providerResponse: row.providerResponse ?? null,
      currentStep: row.currentStep ?? null,
      createdAt: toDate(row.createdAt) ?? new Date(),
      updatedAt: toDate(row.updatedAt) ?? new Date(),
      completedAt: toDate(row.completedAt),
      providerId: row.providerId ?? null,
      providerRef: row.providerRef ?? null,
      amountDzd: Number(row.amountDzd ?? 0),
      paymentMethod: row.paymentMethod,
      dispatchCount: row.dispatchCount,
      lastDispatchAt: toDate(row.lastDispatchAt),
    };
  }

  async getJobHistory(jobId: number): Promise<ProvisioningAttemptSummary[]> {
    const rows = await this.prisma.orm.ProvisioningAttempt.where({ jobId }).all();
    rows.sort(
      (a: any, b: any) => a.attemptNumber - b.attemptNumber,
    );
    return rows.map((row: any) => ({
      id: row.id,
      attemptNumber: row.attemptNumber,
      status: row.status,
      startedAt: toDate(row.startedAt) ?? new Date(),
      completedAt: toDate(row.completedAt),
      durationMs: row.durationMs ?? null,
      errorMessage: row.errorMessage ?? null,
    }));
  }

  async retryJob(
    jobId: number,
    actor: string,
    ipAddress: string,
    idempotencyKey?: string,
  ): Promise<{ jobId: number; status: string; dispatchCount: number }> {
    // Caller-supplied idempotency key: if a job was already re-armed with this
    // key, return the existing result instead of re-arming again.
    if (idempotencyKey) {
      const existing = await this.prisma.orm.ProvisioningJob.where({
        idempotencyKey,
      }).first();
      if (existing) {
        return {
          jobId: existing.id,
          status: existing.status,
          dispatchCount: Number(existing.dispatchCount ?? 0),
        };
      }
    }

    const job = await this.prisma.orm.ProvisioningJob.where({ id: jobId }).first();
    if (!job) {
      throw new NotFoundException(`Provisioning job ${jobId} not found`);
    }

    const retryableStatuses = new Set(['Failed', 'Retrying', 'Queued']);
    if (!retryableStatuses.has(job.status)) {
      throw new BadRequestException(
        `Cannot retry a job in status ${job.status}.`,
      );
    }

    const nextDispatch = Number(job.dispatchCount ?? 0) + 1;
    const category = job.category === 'vps' ? 'vps' : 'hosting';

    await this.prisma.orm.ProvisioningJob.where({ id: jobId }).update({
      status: 'Queued',
      dispatchCount: nextDispatch,
      errorMessage: null,
      currentStep: 'pending',
      lastDispatchAt: toInstant(new Date()),
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });

    await this.queueProducer.enqueueProvisioning({
      provisioningJobId: job.id,
      orderId: job.orderId,
      category,
      dispatchCount: nextDispatch,
    });

    return {
      jobId: job.id,
      status: 'Queued',
      dispatchCount: nextDispatch,
    };
  }

  async cancelJob(
    jobId: number,
    actor: string,
    ipAddress: string,
  ): Promise<{ jobId: number; status: string }> {
    const job = await this.prisma.orm.ProvisioningJob.where({ id: jobId }).first();
    if (!job) {
      throw new NotFoundException(`Provisioning job ${jobId} not found`);
    }

    const cancellableStatuses = new Set(['Queued', 'Processing', 'Retrying']);
    if (!cancellableStatuses.has(job.status)) {
      throw new BadRequestException(
        `Cannot cancel a job in status ${job.status}.`,
      );
    }

    await this.prisma.orm.ProvisioningJob.where({ id: jobId }).update({
      status: 'Cancelled',
      errorMessage: `Cancelled by admin (${actor}) at ${new Date().toISOString()}`,
      completedAt: toInstant(new Date()),
    });

    return { jobId: job.id, status: 'Cancelled' };
  }

  async reconcileProvisioning(options: {
    orderId?: string;
    providerId?: number;
  }): Promise<{
    checked: number;
    recovered: number;
    message: string;
  }> {
    const where: Record<string, unknown> = {};
    if (options.providerId !== undefined) where.providerId = options.providerId;

    // Jobs that have a provider binding but may be missing an external reference
    // (provider created the account but local save failed) or are in a failed
    // state that could be retried safely.
    const jobs = await this.prisma.orm.ProvisioningJob.where(where).all();

    let checked = 0;
    let recovered = 0;

    for (const job of jobs) {
      if (!job.providerId) continue;
      // Skip fully completed jobs.
      if (job.providerRef && job.status === 'Completed') continue;

      checked += 1;

      // Attempt to locate an existing external account using the deterministic
      // username derived from order + domain. If the provider exposes account
      // lookup and finds an account, bind it to the job and re-arm for sync.
      try {
        const username = this.determineUsername(job);
        const existing = await this.providerRuntime.accountSummary(
          job.providerId,
          username,
        );
        if (existing) {
          await this.prisma.orm.ProvisioningJob.where({ id: job.id }).update({
            providerRef: existing.ipAddress ?? existing.username ?? null,
            errorMessage: null,
            currentStep: 'sync_service',
          });
        }
      } catch {
        // Account not found or lookup unsupported - nothing to bind yet.
      }

      // Re-arm failed / retrying / queued jobs for another attempt.
      if (
        job.status === 'Failed' ||
        job.status === 'Retrying' ||
        job.status === 'Queued'
      ) {
        const nextDispatch = Number(job.dispatchCount ?? 0) + 1;
        await this.prisma.orm.ProvisioningJob.where({ id: job.id }).update({
          status: 'Queued',
          dispatchCount: nextDispatch,
          errorMessage: null,
          currentStep: 'pending',
          lastDispatchAt: toInstant(new Date()),
        });

        await this.queueProducer.enqueueProvisioning({
          provisioningJobId: job.id,
          orderId: job.orderId,
          category: job.category === 'vps' ? 'vps' : 'hosting',
          dispatchCount: nextDispatch,
        });
        recovered += 1;
      }
    }

    return {
      checked,
      recovered,
      message: `Reconciliation checked ${checked} job(s), re-armed ${recovered}.`,
    };
  }

  private determineUsername(job: any): string {
    const domain = String(job.domainName ?? 'app.virtanis.dz')
      .toLowerCase()
      .replace(/^www\./, '')
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 8);
    const suffix = crypto
      .createHash('sha256')
      .update(`${job.orderId}:${job.domainName ?? ''}`)
      .digest('hex')
      .slice(0, 4);
    const prefix = /^[a-z]/.test(domain) ? domain : `v${domain}`;
    return `${prefix}${suffix}`.slice(0, 14);
  }
}
