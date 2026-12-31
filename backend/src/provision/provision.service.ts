import crypto from 'node:crypto';
import { Temporal } from 'temporal-polyfill';
import { UnrecoverableError } from 'bullmq';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';

import type { SessionPayload } from '../auth/session.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { VPS_PLANS } from '../lib/hosting-plans.js';
import { UsersRepository } from '../users/users.repository.js';
import {
  HOSTING_PANEL,
  VPS_HYPERVISOR,
} from '../lib/providers/providers.module.js';
import { ProviderRuntimeService } from '../lib/providers/provider-runtime.service.js';
import { ProviderOperationService } from '../lib/providers/provider-operation.service.js';
import { ProviderSelectionService } from '../lib/providers/provider-selection.service.js';
import { verifyProviderPackageQuotas } from '../lib/providers/plus-provider.types.js';
import { isProviderError } from '../lib/providers/provider-errors.js';
import type {
  IHostingPanel,
  ProvisionedHostingResult,
} from '../lib/providers/hosting-panel.interface.js';
import type {
  IVpsHypervisor,
  ProvisionedVpsResult,
} from '../lib/providers/vps-hypervisor.interface.js';
import {
  formatErrorForLog,
  errorMessageForLog,
} from '../common/log-sanitizer.js';
import type { ProvisionBody, ProvisionOrderInput } from './provision.dto.js';
import { ProvisioningEnqueuer, provisioningExternalId } from './provisioning-enqueuer.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { pickOrm } from '../prisma/orm.js';
import { QueueProducerService } from '../queue/queue.producers.js';
import type { ProvisioningWorkflowJob } from '../queue/queue.types.js';

const MAX_PROVISIONING_ATTEMPTS = 5;

type ProvisioningResult = {
  status: 'active';
  serviceId: string;
  ipAddress: string;
};

type ProvisioningProcessResult =
  | ProvisioningResult
  | { skipped: true; reason: string };

interface ResolvedProvisioningOrder {
  order: any;
  job: any;
  userId: number | null;
  email: string;
  fullName: string;
  planId: string;
  planName: string;
  category: 'web' | 'vps';
  domainName: string;
  totalAmountDzd: number;
  paymentMethod: string;
}

interface HostingProviderData {
  category: 'web';
  provisioned: ProvisionedHostingResult;
  operationId: string | null;
  planId: string;
  planName: string;
  priceDzd: number;
  internalServiceId: string | null;
  packageLimits: {
    diskGb: number;
    bandwidthGb?: number;
    mailboxes: number;
    databases: number;
    ftpAccounts?: number;
    websites?: number;
    subdomains?: number;
    inodes?: number;
    nodejs?: boolean;
    redis?: boolean;
    ssl?: boolean;
    backups?: boolean;
  };
  phpVersion: string;
}

interface VpsProviderData {
  category: 'vps';
  provisioned: ProvisionedVpsResult;
  planId: string;
  planName: string;
  priceDzd: number;
  backupSchedule: string;
}

type ProvisioningProviderData = HostingProviderData | VpsProviderData;

function isRetryableProvisioningError(error: unknown): boolean {
  if (!error) return true;
  const name = error instanceof Error ? error.name : '';
  const message = error instanceof Error ? error.message : String(error);
  if (name === 'UnrecoverableError' || /unrecoverable/i.test(message)) {
    return false;
  }
  if (isProviderError(error)) {
    return error.retryable;
  }
  if (error instanceof BadRequestException) return false;
  return true;
}

function jsonObject(value: unknown): Record<string, any> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, any>;
}

function deterministicHostingUsername(orderId: string, domain: string): string {
  const base = domain
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 8);
  const suffix = crypto
    .createHash('sha256')
    .update(`${orderId}:${domain.toLowerCase()}`)
    .digest('hex')
    .slice(0, 4);
  const prefix = /^[a-z]/.test(base) ? base : `v${base}`;
  return `${prefix}${suffix}`.slice(0, 14);
}

@Injectable()
export class ProvisionService {
  constructor(
    private readonly users: UsersRepository,
    private readonly prisma: PrismaService,
    @Inject(HOSTING_PANEL) private readonly hostingPanel: IHostingPanel,
    @Inject(VPS_HYPERVISOR) private readonly vpsHypervisor: IVpsHypervisor,
    private readonly providerRuntime: ProviderRuntimeService,
    private readonly providerOperations: ProviderOperationService,
    private readonly providerSelection: ProviderSelectionService,
    private readonly catalog: CatalogService,
    private readonly queueProducer: QueueProducerService,
    private readonly enqueuer: ProvisioningEnqueuer,
  ) {}

  /**
   * Reads the current status of a provisioning job from the database.
   * Used by the processor and admin layer to short-circuit cancelled jobs
   * before any provider side effect occurs.
   */
  async getJobStatus(jobId: number): Promise<string | null> {
    const job = await this.prisma.orm.ProvisioningJob.where({ id: jobId }).first();
    return job?.status ?? null;
  }

  async run(body: ProvisionBody, session: SessionPayload | null) {
    if (!body.orderId || !body.planId) {
      throw new BadRequestException('orderId and planId are required');
    }

    const result = await this.provisionPaidOrder({
      orderId: body.orderId,
      userId: session?.userId,
      email: session?.email ?? '',
      fullName: 'Virtanis Client',
      planId: body.planId,
      planName: body.planName ?? body.planId,
      category: body.category === 'vps' ? 'vps' : 'web',
      domainName: body.domainName ?? 'app.virtanis.dz',
      totalAmountDzd: Number(body.totalAmountDzd ?? 0),
      paymentMethod: body.paymentMethod ?? 'manual',
    });

    return { ok: true, ...result };
  }

  /**
   * Worker entry point for one provisioning workflow job.
   *
   * The database row is the source of truth and every step is resumable:
   * the provider resource is looked up before creating, its reference is
   * persisted immediately after the provider side effect, and the final
   * activation of the order/service happens in one transaction together with
   * marking the provisioning job completed. The welcome email is only
   * enqueued after that transaction commits.
   */
  async processProvisioningJob(
    data: ProvisioningWorkflowJob,
  ): Promise<ProvisioningProcessResult> {
    const job = await this.prisma.orm.ProvisioningJob.where({
      id: data.provisioningJobId,
    }).first();

    if (!job) {
      throw new UnrecoverableError(
        `Provisioning job ${data.provisioningJobId} was not found.`,
      );
    }
    if (
      job.orderId !== data.orderId ||
      job.externalId !== provisioningExternalId(job.orderId)
    ) {
      throw new UnrecoverableError(
        `Provisioning job ${job.id} does not belong to order ${data.orderId}.`,
      );
    }
    if (job.status === 'Completed') {
      return { skipped: true, reason: 'already_completed' };
    }
    if (job.status === 'Processing') {
      return { skipped: true, reason: 'already_processing' };
    }
    if (job.status === 'Cancelled') {
      return { skipped: true, reason: 'cancelled' };
    }
    if (Number(job.dispatchCount ?? 0) !== Number(data.dispatchCount)) {
      return { skipped: true, reason: 'stale_dispatch' };
    }

    const resolved = await this.resolveOrderForProvisioning(job);
    const attemptNumber = Number(job.attempts ?? 0) + 1;
    const startedAt = Temporal.Now.instant();

    const attempt = await this.prisma.orm.ProvisioningAttempt.create({
      jobId: job.id,
      attemptNumber,
      status: 'Started',
      startedAt,
    });

    await this.prisma.orm.ProvisioningJob.where({ id: job.id }).update({
      status: 'Processing',
      attempts: attemptNumber,
      customerName: resolved.fullName,
      serviceName: resolved.domainName,
      orderId: resolved.order.orderId,
      email: resolved.email,
      category: resolved.category,
      planId: resolved.planId,
      planName: resolved.planName,
      domainName: resolved.domainName,
      paymentMethod: resolved.paymentMethod,
      amountDzd: String(resolved.totalAmountDzd),
      errorMessage: null,
    });

    try {
      const result = await this.executeWorkflow(
        job.id,
        attempt.id,
        resolved,
        startedAt,
      );
      if ('skipped' in result) {
        await this.prisma.orm.ProvisioningJob.where({ id: job.id }).update({
          status: 'Completed',
          currentStep: 'completed',
          completedAt: Temporal.Now.instant(),
        });
      }
      return result;
    } catch (error) {
      const completedAt = Temporal.Now.instant();
      const durationMs = Number(
        completedAt.epochMilliseconds - startedAt.epochMilliseconds,
      );
      try {
        await this.prisma.orm.ProvisioningAttempt.where({ id: attempt.id }).update({
          status: 'Failed',
          completedAt,
          durationMs,
          errorMessage: errorMessageForLog(error).slice(0, 1000),
        });
        const retryable = isRetryableProvisioningError(error);
        await this.prisma.orm.ProvisioningJob.where({ id: job.id }).update({
          status:
            !retryable || attemptNumber >= MAX_PROVISIONING_ATTEMPTS
              ? 'Failed'
              : 'Retrying',
          errorMessage: errorMessageForLog(error).slice(0, 1000),
        });
      } catch (persistError) {
        console.error(
          'Failed to record provisioning attempt failure:',
          formatErrorForLog(persistError),
        );
      }
      throw error;
    }
  }

  /**
   * Synchronous compatibility entry point used by the internal /provision
   * controller. It runs the exact same resumable workflow as the worker; the
   * caller is still bound to the `Paid` order validation.
   */
  async provisionPaidOrder(
    input: ProvisionOrderInput,
  ): Promise<ProvisioningResult> {
    const order = await this.prisma.orm.Order.where({
      orderId: input.orderId,
    }).first();
    if (!order) {
      throw new BadRequestException(`Order ${input.orderId} was not found.`);
    }
    if (order.status !== 'Paid') {
      throw new BadRequestException(
        `Order ${input.orderId} is ${order.status}; only Paid orders may be provisioned.`,
      );
    }

    const externalId = provisioningExternalId(input.orderId);
    let job = await this.prisma.orm.ProvisioningJob.where({ externalId }).first();
    if (!job) {
      const prepared = await this.prisma.db.transaction((rawTx) =>
        this.enqueuer.prepareInTransaction({ orm: pickOrm(rawTx.orm) }, {
          orderId: input.orderId,
          customerName: order.fullName ?? input.fullName,
          serviceName: order.domainName ?? input.domainName,
          email: order.email ?? input.email,
          planId: order.planId ?? input.planId,
          planName: order.planName ?? input.planName,
          category: order.category === 'vps' ? 'vps' : 'web',
          domainName: order.domainName ?? input.domainName,
          paymentMethod: String(order.paymentMethod ?? input.paymentMethod),
          amountDzd: Number(order.totalAmountDzd ?? input.totalAmountDzd),
        }),
      );
      job = await this.prisma.orm.ProvisioningJob.where({
        id: prepared.provisioningJobId,
      }).first();
    }
    if (!job) {
      throw new Error(`Provisioning job for order ${input.orderId} was not created.`);
    }

    const result = await this.processProvisioningJob({
      provisioningJobId: job.id,
      orderId: input.orderId,
      dispatchCount: Number(job.dispatchCount ?? 0),
    });
    if ('skipped' in result) {
      const stored = jsonObject(job.providerData);
      if (stored?.serviceId && stored?.ipAddress) {
        return {
          status: 'active',
          serviceId: String(stored.serviceId),
          ipAddress: String(stored.ipAddress),
        };
      }
      throw new Error(
        `Provisioning for order ${input.orderId} was skipped: ${result.reason}`,
      );
    }
    return result;
  }

  private async resolveOrderForProvisioning(
    job: any,
  ): Promise<ResolvedProvisioningOrder> {
    const order = await this.prisma.orm.Order.where({
      orderId: job.orderId,
    }).first();
    if (!order) {
      throw new UnrecoverableError(
        `Order ${job.orderId} was not found for provisioning job ${job.id}.`,
      );
    }
    if (job.orderId !== order.orderId) {
      throw new UnrecoverableError(
        `Provisioning job ${job.id} does not match order ${order.orderId}.`,
      );
    }

    let user: any = null;
    if (order.userId !== null && order.userId !== undefined) {
      user = await this.prisma.orm.User.where({ id: order.userId }).first();
      if (!user) {
        throw new UnrecoverableError(
          `Order ${order.orderId} references a missing customer account.`,
        );
      }
    } else if (order.email) {
      user = await this.prisma.orm.User.where({
        email: String(order.email).trim().toLowerCase(),
      }).first();
    }

    const terminalStatuses = new Set([
      'Pending_Payment',
      'Payment_Review',
      'Payment_Failed',
      'Cancelled',
      'Failed',
      'Provisioning_Failed',
      'Refunded',
      'Expired',
    ]);
    if (terminalStatuses.has(order.status)) {
      throw new UnrecoverableError(
        `Order ${order.orderId} is ${order.status}; only Paid orders may be provisioned.`,
      );
    }
    // An Active order with a non-completed job means a previous attempt
    // committed the service synchronization but crashed before finalization;
    // resuming the idempotent sync is safe. Every other non-Paid state is not.
    if (order.status !== 'Paid' && order.status !== 'Active') {
      throw new UnrecoverableError(
        `Order ${order.orderId} is ${order.status}; only Paid orders may be provisioned.`,
      );
    }

    return {
      order,
      job,
      userId: user?.id ?? order.userId ?? null,
      email: String(order.email ?? job.email ?? ''),
      fullName: String(order.fullName ?? job.customerName ?? 'Virtanis Client'),
      planId: String(order.planId ?? job.planId ?? ''),
      planName: String(order.planName ?? job.planName ?? order.planId ?? ''),
      category: order.category === 'vps' ? 'vps' : 'web',
      domainName:
        String(order.domainName ?? job.domainName ?? 'app.virtanis.dz').trim() ||
        'app.virtanis.dz',
      totalAmountDzd: Number(order.totalAmountDzd ?? job.amountDzd ?? 0),
      paymentMethod: String(order.paymentMethod ?? job.paymentMethod ?? 'Chargily'),
    };
  }

  private async executeWorkflow(
    jobId: number,
    attemptId: string,
    resolved: ResolvedProvisioningOrder,
    startedAt: Temporal.Instant,
  ): Promise<ProvisioningProcessResult> {
    const storedJob = await this.prisma.orm.ProvisioningJob.where({
      id: jobId,
    }).first();
    if (!storedJob) {
      throw new UnrecoverableError(`Provisioning job ${jobId} disappeared.`);
    }

    let providerData = jsonObject(storedJob.providerData) as
      | ProvisioningProviderData
      | null;

    // A provider side effect is persisted immediately. If it is already on
    // the job we skip provider creation entirely (idempotent resume).
    if (!providerData || !storedJob.providerRef) {
      providerData = resolved.category === 'vps'
        ? await this.provisionVpsResource(jobId, resolved)
        : await this.provisionHostingResource(jobId, resolved);
    }

    const result = await this.synchronizeProvisionedService({
      jobId,
      attemptId,
      resolved,
      providerData,
      startedAt,
    });

    // Welcome email is enqueued only after the sync transaction committed and
    // the provisioning job is marked Completed. The dedupe key collapses
    // duplicate dispatches into one email job. Failure to enqueue the email
    // must not reopen an already-completed provisioning job.
    try {
      await this.queueProducer.enqueueEmail({
        template: 'provisioned_welcome',
        to: resolved.email,
        dedupeKey: `welcome-${resolved.order.orderId}`,
        data: {
          customerName: resolved.fullName,
          orderId: resolved.order.orderId,
          planName: result.planName,
          domainOrHost: result.domainOrHost,
          ipAddress: result.ipAddress,
          nameservers: result.nameservers,
        },
      });
    } catch (error) {
      console.error(
        `Provisioning job ${jobId} completed but welcome email could not be queued for order ${resolved.order.orderId}:`,
        formatErrorForLog(error),
      );
    }

    return {
      status: 'active',
      serviceId: result.serviceId,
      ipAddress: result.ipAddress,
    };
  }

  private async provisionHostingResource(
    jobId: number,
    resolved: ResolvedProvisioningOrder,
  ): Promise<HostingProviderData> {
    const webPlan =
      (await this.catalog.findPlan(resolved.planId, { includeInactive: true })) ??
      (await this.catalog.getPlans({ includeInactive: true })).plans[0];
    if (!webPlan) {
      throw new UnrecoverableError(
        `Hosting plan ${resolved.planId} was not found in the catalog.`,
      );
    }
    const pkg = await this.catalog.resolvePanelPackageMapping(webPlan);

    let provider: any;
    try {
      provider = await this.providerSelection.selectProvider('hosting', {
        requiredDiskGb: pkg.diskGb,
      });
    } catch (error) {
      throw error;
    }

    const providerNameservers =
      Array.isArray(provider.nameservers) &&
      provider.nameservers.filter((n: unknown) => typeof n === 'string' && n.trim()).length > 0
        ? provider.nameservers.map((n: string) => n.trim())
        : ['ns1.virtanis.net', 'ns2.virtanis.net'];

    const isPlus = this.providerSelection.isPlusProvider(provider);
    const providerKind = provider.providerKind ?? (isPlus ? 'plus_datacenter' : 'hestiacp');
    const cleanDomain = resolved.domainName;

    await this.prisma.orm.ProvisioningJob.where({ id: jobId }).update({
      currentStep: 'create_provider_resource',
      providerId: provider.id,
      providerName: provider.name,
    });

    let provisioned: ProvisionedHostingResult;
    let operationId: string | null = null;

    if (isPlus) {
      const subscription = await this.prisma.orm.Subscription.where({
        orderId: resolved.order.orderId,
      }).first();
      const internalServiceId = subscription?.uuid ?? null;
      const username = deterministicHostingUsername(
        resolved.order.orderId,
        cleanDomain,
      );
      const packageName =
        provider.defaultPackage?.trim() ||
        (await this.catalog.resolveProviderPackageName(webPlan.id)) ||
        pkg.packageName;

      // Look up an account that may have been created by a previous attempt
      // whose local persistence failed, so provider accounts are never
      // recreated.
      let existingAccount: any = null;
      try {
        existingAccount = await this.providerRuntime.accountSummary(
          provider.id,
          username,
        );
      } catch (error) {
        if (!(isProviderError(error) && error.code === 'NOT_FOUND')) {
          throw error;
        }
      }

      if (existingAccount) {
        const panelHost = this.safeHostname(provider.endpoint);
        provisioned = {
          provider: 'plus_datacenter',
          username: existingAccount.username || username,
          serverName:
            existingAccount.serverName ||
            provider.defaultServer ||
            panelHost,
          ipAddress: existingAccount.ipAddress,
          controlPanelUrl: `https://${panelHost}:2083`,
          nameservers: providerNameservers,
          packageName: existingAccount.packageName || packageName,
        };
      } else {
        const packageList = await this.providerOperations.run(
          {
            providerId: provider.id,
            providerKind,
            operation: 'whm.listpkgs',
            internalServiceId,
            providerAccountRef: username,
            actorType: 'system',
            actorId: 'provisioning',
            requestSummary: { packageName, purpose: 'pre-provision-check' },
          },
          () => this.providerRuntime.listPackages(provider.id),
        );
        const verifiedPackage = verifyProviderPackageQuotas(
          packageList.value,
          packageName,
          {
            diskGb: pkg.diskGb,
            bandwidthGb: pkg.bandwidthGb,
            mailboxes: pkg.mailboxes,
            databases: pkg.databases,
            ftpAccounts: pkg.ftpAccounts,
          },
        );
        const created = await this.providerOperations.run(
          {
            providerId: provider.id,
            providerKind,
            operation: 'whm.createacct',
            internalServiceId,
            providerAccountRef: username,
            actorType: 'system',
            actorId: 'provisioning',
            requestSummary: {
              domain: cleanDomain,
              username,
              packageName: verifiedPackage.name,
            },
          },
          () =>
            this.providerRuntime.createAccount(provider.id, {
              username,
              domain: cleanDomain,
              email: resolved.email,
              plan: verifiedPackage.name,
            }),
        );
        operationId = created.operationId;
        const createdValue = created.value;
        const panelHost = this.safeHostname(provider.endpoint);
        provisioned = {
          provider: 'plus_datacenter',
          username: createdValue.username || username,
          serverName:
            createdValue.serverName || provider.defaultServer || panelHost,
          ipAddress: createdValue.ipAddress,
          controlPanelUrl: `https://${panelHost}:2083`,
          nameservers: providerNameservers,
          packageName: createdValue.packageName || verifiedPackage.name,
        };
        try {
          await this.providerOperations.run(
            {
              providerId: provider.id,
              providerKind,
              operation: 'whm.start_autossl_check',
              internalServiceId,
              providerAccountRef: provisioned.username,
              actorType: 'system',
              actorId: 'provisioning',
              requestSummary: {
                username: provisioned.username,
                domain: cleanDomain,
              },
            },
            () =>
              this.providerRuntime.enableAutoSsl(
                provider.id,
                provisioned.username,
              ),
          );
        } catch {
          // SSL issuance is asynchronous at the provider and must not fail
          // provisioning of an account that was already created.
        }
      }

      const data: HostingProviderData = {
        category: 'web',
        provisioned,
        operationId,
        planId: webPlan.id,
        planName: `${webPlan.name} Hosting`,
        priceDzd: webPlan.priceDzd,
        internalServiceId,
        packageLimits: {
          diskGb: pkg.diskGb,
          bandwidthGb: pkg.bandwidthGb,
          mailboxes: pkg.mailboxes,
          databases: pkg.databases,
          ftpAccounts: pkg.ftpAccounts,
          websites: pkg.websites,
          subdomains: pkg.subdomains,
          inodes: pkg.inodes,
          nodejs: pkg.nodejs,
          redis: pkg.redis,
          ssl: pkg.ssl,
          backups: pkg.backups,
        },
        phpVersion: pkg.nodejs ? 'PHP 8.3 + Node 20' : 'PHP 8.3',
      };
      await this.persistProviderSideEffect(
        jobId,
        provider,
        provisioned.username,
        data,
      );
      return data;
    }

    provisioned = await this.hostingPanel.createAccount(provider.id, {
      domain: cleanDomain,
      email: resolved.email,
      planId: webPlan.id,
    });
    try {
      await this.hostingPanel.issueSsl(
        provider.id,
        provisioned.username,
        cleanDomain,
      );
    } catch {
      // SSL issuance is asynchronous at the provider and must not fail
      // provisioning of an account that was already created.
    }
    const data: HostingProviderData = {
      category: 'web',
      provisioned,
      operationId: null,
      planId: webPlan.id,
      planName: `${webPlan.name} Hosting`,
      priceDzd: webPlan.priceDzd,
      internalServiceId: null,
      packageLimits: {
        diskGb: pkg.diskGb,
        bandwidthGb: pkg.bandwidthGb,
        mailboxes: pkg.mailboxes,
        databases: pkg.databases,
        ftpAccounts: pkg.ftpAccounts,
        websites: pkg.websites,
        subdomains: pkg.subdomains,
        inodes: pkg.inodes,
        nodejs: pkg.nodejs,
        redis: pkg.redis,
        ssl: pkg.ssl,
        backups: pkg.backups,
      },
      phpVersion: pkg.nodejs ? 'PHP 8.3 + Node 20' : 'PHP 8.3',
    };
    await this.persistProviderSideEffect(
      jobId,
      provider,
      provisioned.username,
      data,
    );
    return data;
  }

  private async provisionVpsResource(
    jobId: number,
    resolved: ResolvedProvisioningOrder,
  ): Promise<VpsProviderData> {
    const vpsPlan =
      VPS_PLANS.find((p) => p.id === resolved.planId) ?? VPS_PLANS[0];
    if (!vpsPlan) {
      throw new UnrecoverableError(
        `VPS plan ${resolved.planId} was not found in the catalog.`,
      );
    }
    const provider = await this.providerSelection.selectProvider('vps');
    const cleanDomain = resolved.domainName;

    await this.prisma.orm.ProvisioningJob.where({ id: jobId }).update({
      currentStep: 'create_provider_resource',
      providerId: provider.id,
      providerName: provider.name,
    });

    const provisioned: ProvisionedVpsResult =
      await this.vpsHypervisor.provisionInstance(provider.id, {
        planId: vpsPlan.id,
        hostname: cleanDomain,
      });

    const data: VpsProviderData = {
      category: 'vps',
      provisioned,
      planId: vpsPlan.id,
      planName: vpsPlan.name,
      priceDzd: vpsPlan.priceDzd,
      backupSchedule: 'Daily at 03:00 UTC (7-day retention)',
    };
    await this.persistProviderSideEffect(
      jobId,
      provider,
      provisioned.vmId,
      data,
    );
    return data;
  }

  private async persistProviderSideEffect(
    jobId: number,
    provider: any,
    providerRef: string,
    data: ProvisioningProviderData,
  ): Promise<void> {
    await this.prisma.orm.ProvisioningJob.where({ id: jobId }).update({
      providerId: provider.id,
      providerName: provider.name,
      providerRef,
      providerData: data as any,
      providerResponse: `Provisioned ${providerRef} on ${provider.name}`,
      currentStep: 'sync_service',
      updatedAt: new Date(),
    });
  }

  private safeHostname(endpoint: unknown): string {
    try {
      return new URL(String(endpoint ?? '')).hostname;
    } catch {
      return String(endpoint ?? '').replace(/^https?:\/\//, '').split('/')[0] || 'panel.virtanis.net';
    }
  }

  private async synchronizeProvisionedService(input: {
    jobId: number;
    attemptId: string;
    resolved: ResolvedProvisioningOrder;
    providerData: ProvisioningProviderData;
    startedAt: Temporal.Instant;
  }): Promise<{
    serviceId: string;
    ipAddress: string;
    planName: string;
    domainOrHost: string;
    nameservers: string[];
  }> {
    const { resolved, providerData, jobId, attemptId, startedAt } = input;
    const order = resolved.order;
    const cleanDomain = resolved.domainName.replace(/^www\./i, '') || resolved.domainName;
    const now = Temporal.Now.instant();

    return this.prisma.db.transaction(
      async (rawTx) => {
        const tx = { orm: pickOrm(rawTx.orm) };
        // Re-read status inside the transaction: a concurrent cancellation
        // must not be overwritten by a late provisioning completion.
        const freshOrder = await tx.orm.Order.where({ orderId: order.orderId }).first();
        if (!freshOrder) {
          throw new UnrecoverableError(`Order ${order.orderId} no longer exists.`);
        }
        if (freshOrder.status !== 'Paid' && freshOrder.status !== 'Active') {
          throw new UnrecoverableError(
            `Order ${order.orderId} is ${freshOrder.status}; only Paid orders may be activated.`,
          );
        }

        const renewsAt: Temporal.Instant =
          providerData.category === 'vps'
            ? Temporal.Now.zonedDateTimeISO().add({ months: 1 }).toInstant()
            : Temporal.Now.zonedDateTimeISO().add({ years: 1 }).toInstant();

        const planName =
          providerData.category === 'vps'
            ? providerData.planName
            : providerData.planName;
        const priceDzd = providerData.priceDzd;

        // Subscription: create or update as part of the same transaction.
        let subscription = await tx.orm.Subscription.where({
          orderId: order.orderId,
        }).first();

        const hosting = providerData.category === 'web' ? providerData : null;
        const subscriptionFields: Record<string, unknown> = {
          userId: resolved.userId,
          planId: resolved.planId,
          planName,
          category: providerData.category,
          domain: cleanDomain,
          status: 'Active',
          priceDzd: String(priceDzd),
          billingPeriod: providerData.category === 'vps' ? 'month' : 'year',
          renewsAt,
          updatedAt: new Date(),
        };
        if (hosting) {
          const { provisioned, packageLimits, phpVersion } = hosting;
          Object.assign(subscriptionFields, {
            username: provisioned.username,
            ftpHost: `ftp.${provisioned.serverName}`,
            ftpPort: 21,
            controlPanelUrl: provisioned.controlPanelUrl,
            nameservers: provisioned.nameservers,
            diskLimitGb: packageLimits.diskGb,
            mailboxesLimit: packageLimits.mailboxes,
            databasesLimit: packageLimits.databases,
            trafficLimitGb: packageLimits.bandwidthGb ?? packageLimits.diskGb * 30,
            websites: [
              {
                id: `web_${crypto.randomBytes(4).toString('hex')}`,
                domain: cleanDomain,
                kind: 'Primary',
                documentRoot: '/public_html',
                phpVersion,
                status: 'Active',
              },
            ],
          });
        } else {
          Object.assign(subscriptionFields, {
            mailboxLimit: undefined,
            renewsAt,
          });
        }
        delete (subscriptionFields as Record<string, unknown>).mailboxLimit;

        if (subscription) {
          await tx.orm.Subscription.where({ id: subscription.id }).update(
            subscriptionFields,
          );
        } else {
          subscription = await tx.orm.Subscription.create({
            uuid: `sub_${crypto.randomBytes(8).toString('hex')}`,
            orderId: order.orderId,
            nameservers: hosting ? hosting.provisioned.nameservers : [],
            createdAt: now,
            ...subscriptionFields,
          } as any);
        }

        let serviceId: string;
        let ipAddress: string;
        let domainOrHost: string;
        let nameservers: string[];

        if (hosting) {
          const { provisioned, packageLimits, phpVersion, operationId } = hosting;
          const existingService = await tx.orm.HostingService.where({
            providerId: hosting ? (await this.getJobProviderId(jobId)) : null,
            providerRef: provisioned.username,
          }).first().catch(() => null);

          let hostingService = existingService ??
            (await tx.orm.HostingService.where({
              subscriptionId: subscription.id,
              name: cleanDomain,
            }).first());

          const serviceConfig = {
            provider: provisioned.provider,
            packageName: provisioned.packageName,
            serverName: provisioned.serverName,
            ipAddress: provisioned.ipAddress,
            controlPanelUrl: provisioned.controlPanelUrl,
            documentRoot: '/public_html',
            phpVersion,
            limits: packageLimits,
          };
          const serviceMeta = {
            orderId: order.orderId,
            planId: resolved.planId,
            planName,
            operationId,
          };

          if (!hostingService) {
            const jobProviderId = await this.getJobProviderId(jobId);
            hostingService = await tx.orm.HostingService.create({
              subscriptionId: subscription.id,
              serviceType: 'WEBSITE',
              name: cleanDomain,
              status: 'Active',
              providerId: jobProviderId,
              providerRef: provisioned.username,
              internalServiceId: hosting.internalServiceId ?? subscription.uuid,
              config: serviceConfig as any,
              metadata: serviceMeta as any,
            });
            if (jobProviderId) {
              const diskToAdd = Math.max(0, Number(hosting.packageLimits.diskGb ?? 0));
              const prv = await tx.orm.HostingProvider.where({
                id: jobProviderId,
              }).first();
              if (prv) {
                await tx.orm.HostingProvider.where({ id: prv.id }).update({
                  activeServices: Number(prv.activeServices ?? 0) + 1,
                  allocatedStorageGb:
                    Number(prv.allocatedStorageGb ?? 0) + diskToAdd,
                });
              }
              const targetServer =
                await this.providerSelection.selectServerForProvider(
                  jobProviderId,
                  diskToAdd,
                );
              if (targetServer) {
                await tx.orm.ProviderServer.where({ id: targetServer.id }).update({
                  activeServices: Number(targetServer.activeServices ?? 0) + 1,
                  allocatedStorageGb:
                    Number(targetServer.allocatedStorageGb ?? 0) + diskToAdd,
                });
              }
            }
            await tx.orm.ServiceEvent.create({
              serviceId: hostingService.id,
              userId: subscription.userId ?? null,
              eventType: 'PROVISIONING_COMPLETED',
              title: 'Hosting account provisioned',
              description: `Account ${provisioned.username} provisioned for ${cleanDomain}`,
              severity: 'Info',
              source: 'System',
              providerRef: provisioned.username,
              metadata: {
                operationId,
                orderId: order.orderId,
              } as any,
            });
          } else {
            await tx.orm.HostingService.where({ id: hostingService.id }).update({
              subscriptionId: subscription.id,
              name: cleanDomain,
              status: 'Active',
              providerId: await this.getJobProviderId(jobId),
              providerRef: provisioned.username,
              internalServiceId: hosting.internalServiceId ?? subscription.uuid,
              config: serviceConfig as any,
              metadata: serviceMeta as any,
            });
          }

          serviceId = hostingService.id;
          ipAddress = provisioned.ipAddress;
          domainOrHost = cleanDomain;
          nameservers = provisioned.nameservers;
        } else {
          const vpsData = providerData as VpsProviderData;
          const provisioned = vpsData.provisioned;
          const existingVps = await tx.orm.VpsServer.where({
            hostname: cleanDomain,
          }).first();
          const vpsFields: Record<string, unknown> = {
            userId: resolved.userId,
            name: `vps-${provisioned.vmId}`,
            hostname: cleanDomain,
            planName,
            os: provisioned.os,
            location: provisioned.location,
            publicIp: provisioned.publicIp,
            additionalIps: [],
            reverseDns: cleanDomain,
            vcpu: provisioned.vcpu,
            ramGb: provisioned.ramGb,
            diskGb: provisioned.diskGb,
            diskUsedGb: 2,
            bandwidthTb: provisioned.bandwidthTb,
            bandwidthUsedGb: 0,
            cpuPercent: 4,
            ramPercent: 12,
            sshUser: 'root',
            sshPort: 22,
            status: 'Active',
            powerState: 'Running',
            priceDzd: String(priceDzd),
            renewsAt,
            backupSchedule: vpsData.backupSchedule,
            updatedAt: new Date(),
          };
          let vpsServer: any;
          if (existingVps) {
            await tx.orm.VpsServer.where({ id: existingVps.id }).update(vpsFields);
            vpsServer = existingVps;
          } else {
            vpsServer = await tx.orm.VpsServer.create({
              uuid: `vps_${crypto.randomBytes(6).toString('hex')}`,
              createdAt: now,
              ...vpsFields,
            } as any);
          }
          serviceId = vpsServer.uuid;
          ipAddress = provisioned.publicIp;
          domainOrHost = provisioned.hostname || cleanDomain;
          nameservers = [];
        }

        await tx.orm.Order.where({ id: freshOrder.id }).update({
          status: 'Active',
          updatedAt: new Date(),
        });

        const finalProviderData = {
          ...(providerData as unknown as Record<string, unknown>),
          serviceId,
          ipAddress,
          nameservers,
          planName,
        };

        const completedAt = Temporal.Now.instant();
        await tx.orm.ProvisioningJob.where({ id: jobId }).update({
          status: 'Completed',
          currentStep: 'completed',
          orderId: order.orderId,
          providerData: finalProviderData as any,
          providerResponse: `Service ${serviceId} activated for ${cleanDomain}`,
          completedAt,
          errorMessage: null,
        });

        await tx.orm.ProvisioningAttempt.where({ id: attemptId }).update({
          status: 'Succeeded',
          completedAt,
          durationMs: Number(
            completedAt.epochMilliseconds - startedAt.epochMilliseconds,
          ),
        });

        return {
          serviceId,
          ipAddress,
          planName,
          domainOrHost,
          nameservers,
        };
      },
      {
        isolationLevel: 'Serializable',
        timeout: 10000,
      },
    );
  }

  private async getJobProviderId(jobId: number): Promise<number | null> {
    const job = await this.prisma.orm.ProvisioningJob.where({ id: jobId }).first();
    return job?.providerId ?? null;
  }
}
