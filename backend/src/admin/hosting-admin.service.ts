import crypto from 'node:crypto';
import { Injectable, Optional } from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';
import { PrismaService } from '../prisma/prisma.service.js';
import { hashPassword } from '../auth/session.js';
import { CatalogService } from '../catalog/catalog.service.js';
import {
  mapHostingPlanToPanelPackage,
  HOSTING_PLANS,
} from '../lib/hosting-plans.js';
import { ProviderRuntimeService } from '../lib/providers/provider-runtime.service.js';
import { ProviderOperationService } from '../lib/providers/provider-operation.service.js';
import { providerError, isProviderError, normalizeProviderError } from '../lib/providers/provider-errors.js';
import {
  verifyProviderPackageQuotas,
  type NormalizedDnsRecordInput,
} from '../lib/providers/plus-provider.types.js';

export interface AdminHostingActionContext {
  staffId: number;
  actor: string;
  ipAddress: string;
}

interface ResolvedHostingService {
  service: any;
  subscription: any;
  providerId: number;
  accountRef: string;
  domain: string;
}

function asProviderId(value: string | number | undefined, field = 'providerId'): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw providerError('VALIDATION', `${field} is required.`);
  }
  return parsed;
}

const PLUS_PROVIDER_KINDS = new Set(['plus_datacenter', 'plus-datacenter', 'plusdatacenter', 'whm']);

function sanitizeUsername(domain: string): string {
  const base = domain
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 8);
  const start = /^[a-z]/.test(base) ? base : `v${base}`;
  return `${start}${crypto.randomBytes(1).toString('hex')}`.slice(0, 16);
}

function parseOptionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw providerError('VALIDATION', 'Numeric provider option is invalid.');
  }
  return parsed;
}

@Injectable()
export class HostingAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly runtime: ProviderRuntimeService,
    private readonly operations: ProviderOperationService,
    @Optional() private readonly catalog?: CatalogService,
  ) {}

  private async resolveService(serviceId: string): Promise<ResolvedHostingService> {
    if (!serviceId || !serviceId.trim()) {
      throw providerError('VALIDATION', 'serviceId is required.');
    }
    const id = serviceId.trim();
    let service = await this.prisma.orm.HostingService.where({ id }).first();
    if (!service) {
      service = await this.prisma.orm.HostingService.where({ internalServiceId: id }).first();
    }
    let subscription: any = null;
    if (!service) {
      subscription = await this.prisma.orm.Subscription.where({ uuid: id }).first();
      if (subscription) {
        const rows = await this.prisma.orm.HostingService.where({
          subscriptionId: subscription.id,
        }).all();
        service =
          rows.find((row) => row.serviceType === 'WEBSITE') ?? rows[0] ?? null;
      }
    }
    if (!service) {
      throw providerError('NOT_FOUND', 'Hosting service not found.');
    }
    if (!subscription) {
      subscription = await this.prisma.orm.Subscription.where({
        id: service.subscriptionId,
      }).first();
    }
    if (!service.providerId) {
      throw providerError('VALIDATION', 'Hosting service is not linked to a provider.');
    }
    if (!service.providerRef) {
      throw providerError('VALIDATION', 'Hosting service has no provider account reference.');
    }
    return {
      service,
      subscription,
      providerId: service.providerId,
      accountRef: service.providerRef,
      domain: service.name,
    };
  }

  private async resolveProviderForDns(input: {
    serviceId?: string;
    providerId?: string;
    zone?: string;
  }): Promise<{ providerId: number; zone: string; internalServiceId: string | null }> {
    if (input.serviceId) {
      const resolved = await this.resolveService(input.serviceId);
      return {
        providerId: resolved.providerId,
        zone: input.zone?.trim() || resolved.domain,
        internalServiceId:
          resolved.service.internalServiceId ?? resolved.service.id,
      };
    }
    const providerId = await this.resolveProviderId(input.providerId);
    const zone = input.zone?.trim();
    if (!zone) throw providerError('VALIDATION', 'DNS zone is required.');
    return { providerId, zone, internalServiceId: null };
  }

  private recordDnsInput(input: Record<string, unknown>): NormalizedDnsRecordInput {
    const name = String(input.name ?? '').trim();
    const type = String(input.type ?? '').trim().toUpperCase();
    const value = String(input.value ?? '').trim();
    const ttl = Number(input.ttl ?? 3600);
    if (!name || !type || !value) {
      throw providerError('VALIDATION', 'DNS record name, type and value are required.');
    }
    if (!Number.isFinite(ttl) || ttl < 0) {
      throw providerError('VALIDATION', 'DNS record TTL is invalid.');
    }
    const priority = parseOptionalNumber(input.priority);
    return { name, type, value, ttl, priority };
  }

  private ctx(context: AdminHostingActionContext) {
    return {
      actorType: 'admin',
      actorId: `${context.staffId}:${context.actor}`,
      ipAddress: context.ipAddress,
    };
  }

  /**
   * Resolves a provider identifier that may be a numeric row id or an
   * external id such as `PRV-PLUS` (the admin snapshot exposes externalId).
   */
  async resolveProviderId(value: string | number | undefined, field = 'providerId'): Promise<number> {
    if (value === undefined || value === null || value === '') {
      throw providerError('VALIDATION', `${field} is required.`);
    }
    const raw = String(value).trim();
    const parsed = Number(raw);
    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
    const row = await this.prisma.orm.HostingProvider.where({ externalId: raw }).first();
    if (!row) {
      throw providerError('NOT_FOUND', 'Provider not found.');
    }
    return row.id;
  }

  isPlusProviderKind(kind: string | null | undefined): boolean {
    return Boolean(kind && PLUS_PROVIDER_KINDS.has(kind.toLowerCase()));
  }

  // ---------------------------------------------------------- provider ----

  async configureProvider(
    body: Record<string, unknown>,
    context: AdminHostingActionContext,
  ) {
    const providerId = await this.resolveProviderId(body.providerId as string);
    await this.runtime.getProviderRow(providerId);
    const saved = await this.runtime.saveConfiguration({
      providerId,
      name: typeof body.name === 'string' ? body.name : undefined,
      hostname: typeof body.hostname === 'string' ? body.hostname : undefined,
      endpoint: typeof body.endpoint === 'string' ? body.endpoint : undefined,
      location: typeof body.location === 'string' ? body.location : undefined,
      website: typeof body.website === 'string' ? body.website : undefined,
      apiUsername: typeof body.apiUsername === 'string' ? body.apiUsername : undefined,
      apiToken: typeof body.apiToken === 'string' ? body.apiToken : undefined,
      defaultServer:
        body.defaultServer === undefined
          ? undefined
          : body.defaultServer === null
            ? null
            : String(body.defaultServer),
      defaultPackage:
        body.defaultPackage === undefined
          ? undefined
          : body.defaultPackage === null
            ? null
            : String(body.defaultPackage),
      maintenanceMode:
        typeof body.maintenanceMode === 'boolean' ? body.maintenanceMode : undefined,
      acceptingOrders:
        typeof body.acceptingOrders === 'boolean' ? body.acceptingOrders : undefined,
      maxAccounts:
        body.maxAccounts === undefined
          ? undefined
          : body.maxAccounts === null || body.maxAccounts === ''
            ? null
            : parseOptionalNumber(body.maxAccounts),
      maxStorageGb:
        body.maxStorageGb === undefined
          ? undefined
          : body.maxStorageGb === null || body.maxStorageGb === ''
            ? null
            : parseOptionalNumber(body.maxStorageGb),
      nameservers:
        body.nameservers === undefined
          ? undefined
          : Array.isArray(body.nameservers)
            ? body.nameservers
                .map((n) => String(n).trim())
                .filter(Boolean)
            : typeof body.nameservers === 'string'
              ? body.nameservers
                  .split(',')
                  .map((n) => n.trim())
                  .filter(Boolean)
              : null,
      connectionStatus:
        typeof body.connectionStatus === 'string' ? body.connectionStatus : undefined,
      apiStatus: typeof body.apiStatus === 'string' ? body.apiStatus : undefined,
      capabilities:
        body.capabilities && typeof body.capabilities === 'object'
          ? (body.capabilities as Record<string, unknown>)
          : undefined,
      providerKind: typeof body.providerKind === 'string' ? body.providerKind : undefined,
    });
    return {
      message: `Provider ${saved.name} configuration saved (credentials encrypted).`,
      data: saved,
    };
  }

  async testProvider(providerIdInput: string, context: AdminHostingActionContext) {
    const providerId = await this.resolveProviderId(providerIdInput);
    const row = await this.runtime.getProviderRow(providerId);
    const result = await this.operations.run(
      {
        providerId,
        providerKind: row.providerKind ?? 'legacy',
        operation: 'provider.test',
        ...this.ctx(context),
      },
      () => this.runtime.testConnection(providerId),
    );
    return {
      message: `Connection verified: ${row.name} (Healthy)`,
      data: result.value,
    };
  }

  async discoverAccounts(providerIdInput: string, context: AdminHostingActionContext) {
    const providerId = await this.resolveProviderId(providerIdInput);
    const row = await this.runtime.getProviderRow(providerId);
    const result = await this.operations.run(
      {
        providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'provider.listAccounts',
        ...this.ctx(context),
      },
      () => this.runtime.listAccounts(providerId),
    );
    await this.prisma.orm.HostingProvider.where({ id: providerId }).update({
      activeServices: result.value.accounts.length,
      lastSync: new Date().toISOString(),
      updatedAt: new Date(),
    });
    return {
      message: `Discovered ${result.value.accounts.length} account(s) on ${row.name}`,
      data: result.value,
    };
  }

  async verifyJetBackup(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const providerId = await this.resolveProviderId(body.providerId as string);
    const accountRef = String(body.accountRef ?? '').trim();
    if (!accountRef) {
      throw providerError('VALIDATION', 'accountRef is required for JetBackup verification.');
    }
    const row = await this.runtime.getProviderRow(providerId);
    const result = await this.operations.run(
      {
        providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'provider.verifyJetBackup',
        providerAccountRef: accountRef,
        ...this.ctx(context),
      },
      () => this.runtime.testJetBackup(providerId, accountRef),
    );
    if (body.enableRestore === true || body.enableDownload === true) {
      await this.runtime.saveConfiguration({
        providerId,
        capabilities: {
          ...(result.value.capabilities as unknown as Record<string, unknown>),
          backupRestore: body.enableRestore === true,
          backupDownload: body.enableDownload === true,
        },
      });
    }
    return {
      message: `JetBackup reseller permissions verified for ${accountRef} (${result.value.backupCount} backup(s)).`,
      data: result.value,
    };
  }

  async listPackages(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const providerId = await this.resolveProviderId(body.providerId as string);
    const row = await this.runtime.getProviderRow(providerId);
    const result = await this.operations.run(
      {
        providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.listpkgs',
        requestSummary: {},
        ...this.ctx(context),
      },
      () => this.runtime.listPackages(providerId),
    );
    return {
      message: `Loaded ${result.value.length} provider package(s) from ${row.name}.`,
      data: { packages: result.value, operationId: result.operationId },
    };
  }

  /**
   * Synchronizes Virtanis hosting plans to WHM packages: creates missing
   * packages and edits packages whose quota limits differ from the plan.
   * Records every package change (created/updated) in PackageChange for
   * audit and change tracking.
   */
  async syncPackages(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const providerId = await this.resolveProviderId(body.providerId as string);
    const row = await this.runtime.getProviderRow(providerId);
    const providerKind = row.providerKind ?? 'plus_datacenter';
    const listed = await this.operations.run(
      {
        providerId,
        providerKind,
        operation: 'whm.listpkgs',
        requestSummary: { purpose: 'package-sync' },
        ...this.ctx(context),
      },
      () => this.runtime.listPackages(providerId),
    );
    const existing = listed.value;
    const { plans } = this.catalog
      ? await this.catalog.getPlans({ includeInactive: true })
      : { plans: HOSTING_PLANS };
    const desired = await Promise.all(
      plans.map(async (plan) => {
        const mapped = this.catalog
          ? await this.catalog.resolvePanelPackageMapping(plan)
          : mapHostingPlanToPanelPackage(plan);
        return {
          name: mapped.packageName,
          diskMb: mapped.diskGb * 1024,
          bandwidthMb: mapped.bandwidthGb * 1024,
          maxWebsites: mapped.websites,
          maxEmail: mapped.mailboxes,
          maxDatabases: mapped.databases,
          maxFtp: mapped.ftpAccounts,
        };
      }),
    );
    const created: string[] = [];
    const updated: string[] = [];
    const unchanged: string[] = [];
    const changes: Array<{
      packageName: string;
      changeType: 'CREATED' | 'UPDATED' | 'UNCHANGED';
      diskMb: number;
      bandwidthMb: number;
      maxWebsites: number;
      maxEmail: number;
      maxDatabases: number;
      maxFtp: number;
      previousValues: Record<string, unknown> | null;
    }> = [];
    for (const pkg of desired) {
      const current = existing.find(
        (entry) => entry.name.trim().toLowerCase() === pkg.name.toLowerCase(),
      );
      if (!current) {
        await this.operations.run(
          {
            providerId,
            providerKind,
            operation: 'whm.addpkg',
            requestSummary: pkg,
            ...this.ctx(context),
          },
          () => this.runtime.createPackage(providerId, pkg),
        );
        created.push(pkg.name);
        changes.push({
          packageName: pkg.name,
          changeType: 'CREATED',
          diskMb: pkg.diskMb,
          bandwidthMb: pkg.bandwidthMb,
          maxWebsites: pkg.maxWebsites,
          maxEmail: pkg.maxEmail,
          maxDatabases: pkg.maxDatabases,
          maxFtp: pkg.maxFtp,
          previousValues: null,
        });
        continue;
      }
      // Only compare fields where the provider reports a finite, non-null
      // value. WHM reports unlimited/unknown limits as null or undefined;
      // those should not trigger a drift alert because the provider does not
      // enforce them.
      const fieldDiffers = (current: number | null | undefined, desired: number) =>
        current !== null && current !== undefined && current !== desired;
      const differs =
        fieldDiffers(current.diskMb, pkg.diskMb) ||
        fieldDiffers(current.bandwidthMb, pkg.bandwidthMb) ||
        fieldDiffers(current.maxWebsites, pkg.maxWebsites) ||
        fieldDiffers(current.maxEmail, pkg.maxEmail) ||
        fieldDiffers(current.maxDatabases, pkg.maxDatabases) ||
        fieldDiffers(current.maxFtp, pkg.maxFtp);
      if (!differs) {
        unchanged.push(pkg.name);
        changes.push({
          packageName: pkg.name,
          changeType: 'UNCHANGED',
          diskMb: pkg.diskMb,
          bandwidthMb: pkg.bandwidthMb,
          maxWebsites: pkg.maxWebsites,
          maxEmail: pkg.maxEmail,
          maxDatabases: pkg.maxDatabases,
          maxFtp: pkg.maxFtp,
          previousValues: null,
        });
        continue;
      }
      await this.operations.run(
        {
          providerId,
          providerKind,
          operation: 'whm.editpkg',
          requestSummary: pkg,
          ...this.ctx(context),
        },
        () => this.runtime.updatePackage(providerId, pkg),
      );
      updated.push(pkg.name);
      changes.push({
        packageName: pkg.name,
        changeType: 'UPDATED',
        diskMb: pkg.diskMb,
        bandwidthMb: pkg.bandwidthMb,
        maxWebsites: pkg.maxWebsites,
        maxEmail: pkg.maxEmail,
        maxDatabases: pkg.maxDatabases,
        maxFtp: pkg.maxFtp,
        previousValues: {
          diskMb: current.diskMb,
          bandwidthMb: current.bandwidthMb,
          maxWebsites: current.maxWebsites,
          maxEmail: current.maxEmail,
          maxDatabases: current.maxDatabases,
          maxFtp: current.maxFtp,
        },
      });
    }
    // Record all package changes for audit
    const staffId = Number(context.staffId);
    for (const ch of changes) {
      if (ch.changeType === 'UNCHANGED') continue;
      await this.prisma.orm.PackageChange.create({
        providerId,
        packageName: ch.packageName,
        changeType: ch.changeType,
        diskMb: ch.diskMb,
        bandwidthMb: ch.bandwidthMb,
        maxWebsites: ch.maxWebsites,
        maxEmail: ch.maxEmail,
        maxDatabases: ch.maxDatabases,
        maxFtp: ch.maxFtp,
        previousValues: ch.previousValues as any,
        changedBy: Number.isInteger(staffId) && staffId > 0 ? staffId : null,
        operationId: listed.operationId,
      });
    }
    await this.prisma.orm.HostingProvider.where({ id: providerId }).update({
      lastSync: new Date().toISOString(),
      updatedAt: new Date(),
    });
    return {
      message: `Package sync complete: ${created.length} created, ${updated.length} updated, ${unchanged.length} unchanged.`,
      data: {
        created,
        updated,
        unchanged,
        packages: desired,
        operationId: listed.operationId,
        changes: changes.filter((c) => c.changeType !== 'UNCHANGED'),
      },
    };
  }

  async createPackage(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const providerId = await this.resolveProviderId(body.providerId as string);
    const name = String(body.name ?? '').trim();
    if (!name) throw providerError('VALIDATION', 'Package name is required.');
    const row = await this.runtime.getProviderRow(providerId);
    const input = {
      name,
      diskMb: parseOptionalNumber(body.diskMb),
      bandwidthMb: parseOptionalNumber(body.bandwidthMb),
      maxWebsites: parseOptionalNumber(body.maxWebsites),
      maxEmail: parseOptionalNumber(body.maxEmail),
      maxDatabases: parseOptionalNumber(body.maxDatabases),
      maxFtp: parseOptionalNumber(body.maxFtp),
    };
    await this.operations.run(
      {
        providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.addpkg',
        requestSummary: input,
        ...this.ctx(context),
      },
      () => this.runtime.createPackage(providerId, input),
    );
    const staffId = Number(context.staffId);
    await this.prisma.orm.PackageChange.create({
      providerId,
      packageName: name,
      changeType: 'CREATED',
      diskMb: input.diskMb ?? 0,
      bandwidthMb: input.bandwidthMb ?? 0,
      maxWebsites: input.maxWebsites ?? 0,
      maxEmail: input.maxEmail ?? 0,
      maxDatabases: input.maxDatabases ?? 0,
      maxFtp: input.maxFtp ?? 0,
      previousValues: null,
      changedBy: Number.isInteger(staffId) && staffId > 0 ? staffId : null,
    });
    return { message: `Package ${name} created.`, data: input };
  }

  async updatePackage(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const providerId = await this.resolveProviderId(body.providerId as string);
    const name = String(body.name ?? '').trim();
    if (!name) throw providerError('VALIDATION', 'Package name is required.');
    const row = await this.runtime.getProviderRow(providerId);
    const input = {
      name,
      diskMb: parseOptionalNumber(body.diskMb),
      bandwidthMb: parseOptionalNumber(body.bandwidthMb),
      maxWebsites: parseOptionalNumber(body.maxWebsites),
      maxEmail: parseOptionalNumber(body.maxEmail),
      maxDatabases: parseOptionalNumber(body.maxDatabases),
      maxFtp: parseOptionalNumber(body.maxFtp),
    };
    await this.operations.run(
      {
        providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.editpkg',
        requestSummary: input,
        ...this.ctx(context),
      },
      () => this.runtime.updatePackage(providerId, input),
    );
    const staffId = Number(context.staffId);
    await this.prisma.orm.PackageChange.create({
      providerId,
      packageName: name,
      changeType: 'UPDATED',
      diskMb: input.diskMb ?? 0,
      bandwidthMb: input.bandwidthMb ?? 0,
      maxWebsites: input.maxWebsites ?? 0,
      maxEmail: input.maxEmail ?? 0,
      maxDatabases: input.maxDatabases ?? 0,
      maxFtp: input.maxFtp ?? 0,
      previousValues: null,
      changedBy: Number.isInteger(staffId) && staffId > 0 ? staffId : null,
    });
    return { message: `Package ${name} updated.`, data: input };
  }

  // ---------------------------------------------------------- hosting ----

  async provisionAccount(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const domain = String(body.domain ?? '').trim().toLowerCase();
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!domain || !domain.includes('.')) {
      throw providerError('VALIDATION', 'A valid domain is required.');
    }
    if (!email || !email.includes('@')) {
      throw providerError('VALIDATION', 'A valid contact email is required.');
    }
    const planId = String(body.planId ?? 'v-start');
    const resolvedPlan =
      (this.catalog
        ? await this.catalog.findPlan(planId, { includeInactive: true })
        : null) ??
      HOSTING_PLANS.find((plan) => plan.id === planId) ??
      HOSTING_PLANS[0];
    const planMapping = mapHostingPlanToPanelPackage(resolvedPlan);
    const mappedPackageName = this.catalog
      ? await this.catalog.resolveProviderPackageName(resolvedPlan.id)
      : null;
    const packageName =
      String(body.packageName ?? '').trim() ||
      mappedPackageName ||
      planMapping.packageName;

    let providerId: number;
    if (body.providerId !== undefined && body.providerId !== null && body.providerId !== '') {
      providerId = await this.resolveProviderId(body.providerId as string);
    } else {
      const providers = await this.prisma.orm.HostingProvider.where({
        providerKind: 'plus_datacenter',
      }).all();
      const match =
        providers.find((p) => !p.maintenanceMode && p.connectionStatus === 'Online') ??
        providers.find((p) => !p.maintenanceMode) ??
        providers[0];
      if (!match) {
        throw providerError('NOT_FOUND', 'No Plus Datacenter provider is configured.');
      }
      providerId = match.id;
    }
    const row = await this.runtime.getProviderRow(providerId);
    if (row.maintenanceMode) {
      throw providerError('CONFLICT', 'Provider is in maintenance mode.');
    }
    if (
      row.providerKind !== 'plus_datacenter' &&
      row.providerKind !== 'whm' &&
      row.providerKind !== 'plus-datacenter'
    ) {
      throw providerError('UNSUPPORTED', 'Provider is not configured for Plus Datacenter provisioning.');
    }

    // Resolve or create the subscription/service ownership context.
    let subscription: any = null;
    if (body.subscriptionId) {
      const subId = String(body.subscriptionId);
      subscription =
        (await this.prisma.orm.Subscription.where({ uuid: subId }).first()) ??
        (Number.isInteger(Number(subId))
          ? await this.prisma.orm.Subscription.where({ id: Number(subId) }).first()
          : null);
      if (!subscription) throw providerError('NOT_FOUND', 'Subscription not found.');
    } else {
      let user: any = await this.prisma.orm.User.where({ email }).first();
      if (!user) {
        user = await this.prisma.orm.User.create({
          email,
          fullName: String(body.fullName ?? 'Virtanis Test Account'),
          role: 'customer',
          passwordHash: await hashPassword(crypto.randomBytes(24).toString('base64url')),
          isVerified: true,
        });
      }
      subscription = await this.prisma.orm.Subscription.where({
        userId: user.id,
        domain,
        category: 'web',
      }).first();
      if (!subscription) {
        const now = Temporal.Now.instant();
        subscription = await this.prisma.orm.Subscription.create({
          uuid: `hst_${crypto.randomBytes(4).toString('hex')}`,
          userId: user.id,
          planId: resolvedPlan.id,
          planName: `${planMapping.packageName} (Admin)`,
          category: 'web',
          domain,
          status: 'Pending',
          priceDzd: '0',
          billingPeriod: 'month',
          renewsAt: Temporal.Now.zonedDateTimeISO().add({ months: 1 }).toInstant(),
          nameservers: [],
        });
        subscription = await this.prisma.orm.Subscription.where({ id: subscription.id }).first();
      }
    }
    if (!subscription) throw providerError('NOT_FOUND', 'Subscription not found.');
    const existingService = await this.prisma.orm.HostingService.where({
      subscriptionId: subscription.id,
    }).all();
    if (existingService.some((s) => s.providerRef && s.status !== 'Expired')) {
      throw providerError(
        'CONFLICT',
        'This subscription already has an active hosting account.',
      );
    }

    const username =
      String(body.username ?? '').trim().toLowerCase() || sanitizeUsername(domain);
    if (!/^[a-z][a-z0-9]{1,15}$/.test(username)) {
      throw providerError('VALIDATION', 'Hosting username is invalid.');
    }
    const internalServiceId = subscription.uuid;

    // Verify that the target WHM package exists and its quotas cover the
    // Virtanis plan before creating any provider account.
    const packageList = await this.operations.run(
      {
        providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.listpkgs',
        internalServiceId,
        providerAccountRef: username,
        requestSummary: { packageName, purpose: 'pre-provision-check' },
        ...this.ctx(context),
      },
      () => this.runtime.listPackages(providerId),
    );
    const verifiedPackage = verifyProviderPackageQuotas(
      packageList.value,
      packageName,
      {
        diskGb: planMapping.diskGb,
        bandwidthGb: planMapping.bandwidthGb,
        mailboxes: planMapping.mailboxes,
        databases: planMapping.databases,
        ftpAccounts: planMapping.ftpAccounts,
      },
    );

    const created = await this.operations.run(
      {
        providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.createacct',
        internalServiceId,
        providerAccountRef: username,
        requestSummary: { domain, username, packageName: verifiedPackage.name },
        ...this.ctx(context),
      },
      () =>
        this.runtime.createAccount(providerId, {
          username,
          domain,
          email,
          plan: verifiedPackage.name,
          password: typeof body.password === 'string' ? body.password : undefined,
        }),
    );

    const result = created.value;
    const accountUsername = result.username || username;
    const config = {
      provider: 'plus_datacenter',
      username: accountUsername,
      packageName: result.packageName || verifiedPackage.name,
      serverName: result.serverName || row.defaultServer || '',
      ipAddress: result.ipAddress,
      controlPanelUrl: `${new URL(row.endpoint).hostname}:2083`,
      planId: resolvedPlan.id,
    };
    let service: any;
    try {
      service = await this.prisma.orm.HostingService.create({
        subscriptionId: subscription.id,
        serviceType: 'WEBSITE',
        name: domain,
        status: 'Active',
        providerId,
        providerRef: accountUsername,
        internalServiceId,
        config: config as any,
        metadata: {
          source: 'admin',
          actor: context.actor,
          operationId: created.operationId,
        } as any,
      });
      await this.prisma.orm.Subscription.where({ id: subscription.id }).update({
        status: 'Active',
        username: accountUsername,
        controlPanelUrl: `https://${new URL(row.endpoint).hostname}:2083`,
        websites: [
          {
            id: `web_${crypto.randomBytes(4).toString('hex')}`,
            domain,
            kind: 'Primary',
            documentRoot: '/public_html',
            phpVersion: 'PHP 8.3',
            status: 'Active',
          },
        ] as any,
        updatedAt: new Date(),
      });
    } catch (error) {
      throw providerError(
        'PARTIAL_FAILURE',
        `Provider account ${accountUsername} was created but could not be linked locally. Run hosting.reconcile to recover (operation ${created.operationId}).`,
        {
          details: {
            operationId: created.operationId,
            providerAccountRef: accountUsername,
            internalServiceId,
          },
          cause: error,
        },
      );
    }
    await this.operations.recordServiceEvent(
      service.id,
      {
        providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.createacct',
        internalServiceId,
        providerAccountRef: accountUsername,
        serviceEvent: {
          eventType: 'PROVISIONING_COMPLETED',
          title: 'Hosting account provisioned',
          description: `Account ${accountUsername} created for ${domain} (${verifiedPackage.name})`,
          source: 'Admin',
          userId: subscription.userId,
        },
      },
      'Success',
      undefined,
      created.operationId,
    );

    return {
      message: `Hosting account ${accountUsername} (${domain}) provisioned on ${row.name}.`,
      data: {
        internalServiceId,
        hostingServiceId: service.id,
        subscriptionUuid: subscription.uuid,
        providerId,
        username: accountUsername,
        domain,
        packageName: result.packageName || verifiedPackage.name,
        ipAddress: result.ipAddress,
        serverName: result.serverName,
        operationId: created.operationId,
      },
    };
  }

  async inspectAccount(serviceId: string, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(serviceId);
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.accountsummary',
        internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef },
        ...this.ctx(context),
      },
      () => this.runtime.accountSummary(resolved.providerId, resolved.accountRef),
    );
    const account = result.value;
    const nextStatus =
      account.status === 'Suspended'
        ? 'Suspended'
        : account.status === 'Pending'
          ? 'Pending'
          : 'Active';
    await this.prisma.orm.HostingService.where({ id: resolved.service.id }).update({
      status: nextStatus,
      updatedAt: new Date(),
    });
    return {
      message: `Account ${account.username} is ${account.status} (${account.domain}).`,
      data: {
        internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
        hostingServiceId: resolved.service.id,
        account,
        operationId: result.operationId,
      },
    };
  }

  async suspendAccount(
    body: Record<string, unknown>,
    context: AdminHostingActionContext,
  ) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const reason = String(body.reason ?? 'Suspended by Virtanis administrator').slice(0, 200);
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.suspendacct',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, reason },
        serviceEvent: {
          eventType: 'STATUS_CHANGED',
          title: 'Hosting account suspended',
          description: reason,
          source: 'Admin',
          userId: resolved.subscription?.userId ?? null,
        },
        ...this.ctx(context),
      },
      () => this.runtime.suspendAccount(resolved.providerId, resolved.accountRef, reason),
    );
    await this.prisma.orm.HostingService.where({ id: resolved.service.id }).update({
      status: 'Suspended',
      updatedAt: new Date(),
    });
    if (resolved.subscription) {
      await this.prisma.orm.Subscription.where({ id: resolved.subscription.id }).update({
        status: 'Suspended',
        updatedAt: new Date(),
      });
    }
    return {
      message: `Account ${resolved.accountRef} suspended.`,
      data: {
        internalServiceId,
        hostingServiceId: resolved.service.id,
        username: resolved.accountRef,
        status: 'Suspended',
        operationId: result.operationId,
      },
    };
  }

  async unsuspendAccount(serviceId: string, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(serviceId);
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.unsuspendacct',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef },
        serviceEvent: {
          eventType: 'STATUS_CHANGED',
          title: 'Hosting account unsuspended',
          description: `Account ${resolved.accountRef} reactivated`,
          source: 'Admin',
          userId: resolved.subscription?.userId ?? null,
        },
        ...this.ctx(context),
      },
      () => this.runtime.unsuspendAccount(resolved.providerId, resolved.accountRef),
    );
    await this.prisma.orm.HostingService.where({ id: resolved.service.id }).update({
      status: 'Active',
      updatedAt: new Date(),
    });
    if (resolved.subscription) {
      await this.prisma.orm.Subscription.where({ id: resolved.subscription.id }).update({
        status: 'Active',
        updatedAt: new Date(),
      });
    }
    return {
      message: `Account ${resolved.accountRef} unsuspended.`,
      data: {
        internalServiceId,
        hostingServiceId: resolved.service.id,
        username: resolved.accountRef,
        status: 'Active',
        operationId: result.operationId,
      },
    };
  }

  async terminateAccount(
    body: Record<string, unknown>,
    context: AdminHostingActionContext,
  ) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const confirm = String(body.confirm ?? '').trim();
    if (!confirm || !['TERMINATE', resolved.accountRef, resolved.domain].includes(confirm)) {
      throw providerError(
        'VALIDATION',
        'Termination requires explicit confirmation (account username, domain or TERMINATE).',
      );
    }
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.removeacct',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef },
        serviceEvent: {
          eventType: 'STATUS_CHANGED',
          title: 'Hosting account terminated',
          description: `Account ${resolved.accountRef} removed at provider`,
          source: 'Admin',
          userId: resolved.subscription?.userId ?? null,
        },
        ...this.ctx(context),
      },
      () => this.runtime.removeAccount(resolved.providerId, resolved.accountRef),
    );
    await this.prisma.orm.HostingService.where({ id: resolved.service.id }).update({
      status: 'Expired',
      updatedAt: new Date(),
    });
    if (resolved.subscription) {
      await this.prisma.orm.Subscription.where({ id: resolved.subscription.id }).update({
        status: 'Expired',
        updatedAt: new Date(),
      });
    }
    return {
      message: `Account ${resolved.accountRef} terminated.`,
      data: {
        internalServiceId,
        hostingServiceId: resolved.service.id,
        username: resolved.accountRef,
        status: 'Expired',
        operationId: result.operationId,
      },
    };
  }

  async changePackage(
    body: Record<string, unknown>,
    context: AdminHostingActionContext,
  ) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const packageName = String(body.packageName ?? '').trim();
    if (!packageName) throw providerError('VALIDATION', 'packageName is required.');
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.changepackage',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, packageName },
        serviceEvent: {
          eventType: 'CONFIGURATION_CHANGED',
          title: 'Hosting package changed',
          description: `Package changed to ${packageName}`,
          source: 'Admin',
          userId: resolved.subscription?.userId ?? null,
        },
        ...this.ctx(context),
      },
      () => this.runtime.changePackage(resolved.providerId, resolved.accountRef, packageName),
    );
    const existingConfig =
      resolved.service.config && typeof resolved.service.config === 'object'
        ? (resolved.service.config as Record<string, unknown>)
        : {};
    await this.prisma.orm.HostingService.where({ id: resolved.service.id }).update({
      config: { ...existingConfig, packageName } as any,
      updatedAt: new Date(),
    });
    return {
      message: `Package for ${resolved.accountRef} changed to ${packageName}.`,
      data: {
        internalServiceId,
        hostingServiceId: resolved.service.id,
        packageName,
        operationId: result.operationId,
      },
    };
  }

  async changePassword(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const password = String(body.password ?? '');
    if (password.length < 10) {
      throw providerError('VALIDATION', 'Password must be at least 10 characters.');
    }
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.passwd',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef },
        ...this.ctx(context),
      },
      () => this.runtime.changePassword(resolved.providerId, resolved.accountRef, password),
    );
    return {
      message: `Password updated for ${resolved.accountRef}.`,
      data: { internalServiceId, operationId: result.operationId },
    };
  }

  async syncUsage(serviceId: string, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(serviceId);
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.usage',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, domain: resolved.domain },
        ...this.ctx(context),
      },
      () => this.runtime.getUsage(resolved.providerId, resolved.accountRef, resolved.domain),
    );
    const snapshot = result.value;
    const recordedAt = Temporal.Now.instant();
    for (const metric of snapshot.metrics) {
      const existing = await this.prisma.orm.ServiceUsage.where({
        serviceId: resolved.service.id,
        metric: metric.metric,
        recordedAt,
      }).first();
      if (existing) continue;
      await this.prisma.orm.ServiceUsage.create({
        serviceId: resolved.service.id,
        metric: metric.metric,
        value: metric.available && metric.value !== null ? metric.value : 0,
        unit: metric.unit,
        available: metric.available,
        unavailableReason: metric.available ? null : metric.reason ?? 'Unavailable from provider',
        source: metric.source ?? snapshot.source,
        recordedAt,
      });
    }
    await this.applyUsageSnapshotToSubscription(resolved, snapshot.metrics);
    return {
      message: `Usage synchronized for ${resolved.accountRef}.`,
      data: {
        internalServiceId,
        hostingServiceId: resolved.service.id,
        usage: snapshot,
        operationId: result.operationId,
      },
    };
  }

  private async applyUsageSnapshotToSubscription(
    resolved: ResolvedHostingService,
    metrics: Array<{
      metric: string;
      value: number | null;
      available: boolean;
    }>,
  ): Promise<void> {
    if (!resolved.subscription) return;
    const available = (name: string): number | null => {
      const metric = metrics.find((m) => m.metric === name);
      return metric && metric.available && metric.value !== null ? metric.value : null;
    };
    const update: Record<string, unknown> = { updatedAt: new Date() };
    const disk = available('disk_used_gb');
    if (disk !== null) update.diskUsedGb = disk;
    const bandwidth = available('bandwidth_used_gb');
    if (bandwidth !== null) update.trafficUsedGb = bandwidth;
    const mailboxes = available('mailbox_count');
    if (mailboxes !== null) update.mailboxesUsed = Math.round(mailboxes);
    const databases = available('database_count');
    if (databases !== null) update.databasesUsed = Math.round(databases);
    if (Object.keys(update).length > 1) {
      await this.prisma.orm.Subscription.where({ id: resolved.subscription.id }).update(
        update as any,
      );
    }
  }

  async sslInspect(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const domain = String(body.domain ?? resolved.domain);
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.ssl.status',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, domain },
        ...this.ctx(context),
      },
      () => this.runtime.getSslInfo(resolved.providerId, resolved.accountRef, domain),
    );
    return {
      message: `SSL status retrieved for ${domain}: ${result.value.status}.`,
      data: { internalServiceId, ssl: result.value, operationId: result.operationId },
    };
  }

  async sslEnable(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const domain = String(body.domain ?? resolved.domain);
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.start_autossl_check',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, domain },
        serviceEvent: {
          eventType: 'SSL_ISSUED',
          title: 'AutoSSL check triggered',
          description: `AutoSSL requested for ${domain}`,
          source: 'Admin',
          userId: resolved.subscription?.userId ?? null,
        },
        ...this.ctx(context),
      },
      () => this.runtime.enableAutoSsl(resolved.providerId, resolved.accountRef),
    );
    return {
      message: `AutoSSL requested for ${domain}.`,
      data: { internalServiceId, domain, operationId: result.operationId },
    };
  }

  async dnsList(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const target = await this.resolveProviderForDns({
      serviceId: typeof body.serviceId === 'string' ? body.serviceId : undefined,
      providerId: typeof body.providerId === 'string' ? body.providerId : undefined,
      zone: typeof body.zone === 'string' ? body.zone : undefined,
    });
    const row = await this.runtime.getProviderRow(target.providerId);
    const result = await this.operations.run(
      {
        providerId: target.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.dumpzone',
        internalServiceId: target.internalServiceId,
        requestSummary: { zone: target.zone },
        ...this.ctx(context),
      },
      () => this.runtime.dumpZone(target.providerId, target.zone),
    );
    return {
      message: `DNS zone ${target.zone} loaded (${result.value.length} record(s)).`,
      data: { zone: target.zone, records: result.value, operationId: result.operationId },
    };
  }

  async dnsAdd(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const target = await this.resolveProviderForDns({
      serviceId: typeof body.serviceId === 'string' ? body.serviceId : undefined,
      providerId: typeof body.providerId === 'string' ? body.providerId : undefined,
      zone: typeof body.zone === 'string' ? body.zone : undefined,
    });
    const record = this.recordDnsInput(body);
    const row = await this.runtime.getProviderRow(target.providerId);
    const result = await this.operations.run(
      {
        providerId: target.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.addzonerecord',
        internalServiceId: target.internalServiceId,
        requestSummary: { zone: target.zone, record },
        ...this.ctx(context),
      },
      () => this.runtime.addZoneRecord(target.providerId, target.zone, record),
    );
    return {
      message: `${record.type} record added to ${target.zone}.`,
      data: { zone: target.zone, line: result.value.line, operationId: result.operationId },
    };
  }

  async dnsEdit(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const target = await this.resolveProviderForDns({
      serviceId: typeof body.serviceId === 'string' ? body.serviceId : undefined,
      providerId: typeof body.providerId === 'string' ? body.providerId : undefined,
      zone: typeof body.zone === 'string' ? body.zone : undefined,
    });
    const line = parseOptionalNumber(body.line);
    if (line === undefined) throw providerError('VALIDATION', 'DNS record line is required.');
    const record = this.recordDnsInput(body);
    const row = await this.runtime.getProviderRow(target.providerId);
    const result = await this.operations.run(
      {
        providerId: target.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.editzonerecord',
        internalServiceId: target.internalServiceId,
        requestSummary: { zone: target.zone, line, record },
        ...this.ctx(context),
      },
      () => this.runtime.editZoneRecord(target.providerId, target.zone, line, record),
    );
    return {
      message: `${record.type} record updated on ${target.zone}.`,
      data: { zone: target.zone, line, operationId: result.operationId },
    };
  }

  async dnsRemove(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const target = await this.resolveProviderForDns({
      serviceId: typeof body.serviceId === 'string' ? body.serviceId : undefined,
      providerId: typeof body.providerId === 'string' ? body.providerId : undefined,
      zone: typeof body.zone === 'string' ? body.zone : undefined,
    });
    const line = parseOptionalNumber(body.line);
    if (line === undefined) throw providerError('VALIDATION', 'DNS record line is required.');
    const row = await this.runtime.getProviderRow(target.providerId);
    const result = await this.operations.run(
      {
        providerId: target.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.removezonerecord',
        internalServiceId: target.internalServiceId,
        requestSummary: { zone: target.zone, line },
        ...this.ctx(context),
      },
      () => this.runtime.removeZoneRecord(target.providerId, target.zone, line),
    );
    return {
      message: `DNS record removed from ${target.zone}.`,
      data: { zone: target.zone, line, operationId: result.operationId },
    };
  }

  async emailList(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.email.list_pops',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef },
        ...this.ctx(context),
      },
      async () => {
        const mailboxes = await this.runtime.listMailboxes(
          resolved.providerId,
          resolved.accountRef,
        );
        const forwarders = await this.runtime
          .listForwarders(resolved.providerId, resolved.accountRef)
          .catch(() => []);
        return { mailboxes, forwarders };
      },
    );
    return {
      message: `Email resources loaded for ${resolved.accountRef}.`,
      data: {
        mailboxes: result.value.mailboxes,
        forwarders: result.value.forwarders,
        providerKind: row.providerKind,
        operationId: result.operationId,
      },
    };
  }

  async emailCreate(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const localPart = String(body.localPart ?? '').trim().toLowerCase();
    if (!/^[a-z0-9._-]+$/.test(localPart)) {
      throw providerError('VALIDATION', 'Invalid mailbox local part.');
    }
    const password =
      typeof body.password === 'string' && body.password.length >= 8
        ? body.password
        : crypto.randomBytes(12).toString('base64url');
    const quotaMb = parseOptionalNumber(body.quotaMb) ?? 1024;
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.email.add_pop',
        internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, localPart, quotaMb },
        ...this.ctx(context),
      },
      () =>
        this.runtime.createMailbox(resolved.providerId, {
          username: resolved.accountRef,
          domain: resolved.domain,
          localPart,
          password,
          quotaMb,
        }),
    );
    return {
      message: `Mailbox ${localPart}@${resolved.domain} created.`,
      data: { address: `${localPart}@${resolved.domain}`, operationId: result.operationId },
    };
  }

  async emailDelete(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!email.includes('@')) throw providerError('VALIDATION', 'Mailbox address is required.');
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.email.delete_pop',
        internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, email },
        ...this.ctx(context),
      },
      () => this.runtime.deleteMailbox(resolved.providerId, resolved.accountRef, email),
    );
    return { message: `Mailbox ${email} deleted.`, data: { operationId: result.operationId } };
  }

  async databaseList(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.mysql.list_databases',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef },
        ...this.ctx(context),
      },
      async () => {
        const adapter = await this.runtime.getAdapter(resolved.providerId);
        return adapter.listDatabasesAndUsers(resolved.accountRef);
      },
    );
    return {
      message: `Databases loaded for ${resolved.accountRef}.`,
      data: { ...result.value, providerKind: row.providerKind, operationId: result.operationId },
    };
  }

  async databaseCreate(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const rawName = String(body.name ?? '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!rawName) throw providerError('VALIDATION', 'Database name is required.');
    const dbName = rawName.startsWith(`${resolved.accountRef}_`)
      ? rawName
      : `${resolved.accountRef}_${rawName}`;
    const dbUser = String(body.dbUser ?? `${resolved.accountRef}_u${crypto.randomBytes(2).toString('hex')}`)
      .toLowerCase()
      .slice(0, 16);
    const password =
      typeof body.password === 'string' && body.password.length >= 8
        ? body.password
        : crypto.randomBytes(12).toString('base64url');
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.mysql.create',
        internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, dbName, dbUser },
        ...this.ctx(context),
      },
      () =>
        this.runtime.createDatabase(resolved.providerId, {
          username: resolved.accountRef,
          dbName,
          dbUser,
          password,
        }),
    );
    return {
      message: `Database ${dbName} created.`,
      data: { dbName, dbUser, operationId: result.operationId },
    };
  }

  async databaseDelete(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const dbName = String(body.dbName ?? '').trim();
    if (!dbName) throw providerError('VALIDATION', 'dbName is required.');
    const dbUser = typeof body.dbUser === 'string' ? body.dbUser.trim() : undefined;
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.mysql.delete',
        internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, dbName },
        ...this.ctx(context),
      },
      () => this.runtime.deleteDatabase(resolved.providerId, resolved.accountRef, dbName, dbUser),
    );
    return { message: `Database ${dbName} deleted.`, data: { operationId: result.operationId } };
  }

  async databasePrivileges(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const dbUser = String(body.dbUser ?? '').trim();
    const dbName = String(body.dbName ?? '').trim();
    const privileges = String(body.privileges ?? '').trim();
    if (!dbUser || !dbName || !privileges) {
      throw providerError('VALIDATION', 'dbUser, dbName and privileges are required.');
    }
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.mysql.set_privileges',
        internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, dbUser, dbName, privileges },
        ...this.ctx(context),
      },
      () =>
        this.runtime.setDatabaseUserPrivileges(resolved.providerId, {
          username: resolved.accountRef,
          dbUser,
          dbName,
          privileges,
        }),
    );
    return {
      message: `Privileges updated for ${dbUser} on ${dbName}.`,
      data: { operationId: result.operationId },
    };
  }

  async ftpList(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.ftp.list_ftp',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef },
        ...this.ctx(context),
      },
      () => this.runtime.listFtpAccounts(resolved.providerId, resolved.accountRef),
    );
    return {
      message: `FTP accounts loaded for ${resolved.accountRef}.`,
      data: { accounts: result.value, operationId: result.operationId },
    };
  }

  async ftpCreate(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const localUser = String(body.ftpUser ?? '').trim().toLowerCase();
    if (!/^[a-z0-9._-]+$/.test(localUser)) {
      throw providerError('VALIDATION', 'Invalid FTP username.');
    }
    const ftpUser = localUser.includes('@')
      ? localUser
      : `${localUser}@${resolved.domain}`;
    const password =
      typeof body.password === 'string' && body.password.length >= 8
        ? body.password
        : crypto.randomBytes(12).toString('base64url');
    const homedir = String(body.homedir ?? `public_ftp`).trim() || 'public_ftp';
    const quotaMb = parseOptionalNumber(body.quotaMb) ?? 1024;
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.ftp.add_ftp',
        internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, ftpUser, homedir, quotaMb },
        ...this.ctx(context),
      },
      () =>
        this.runtime.addFtpAccount(resolved.providerId, {
          username: resolved.accountRef,
          ftpUser,
          password,
          homedir,
          quotaMb,
        }),
    );
    return {
      message: `FTP account ${ftpUser} created.`,
      data: { ftpUser, operationId: result.operationId },
    };
  }

  async ftpDelete(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const ftpUser = String(body.ftpUser ?? '').trim().toLowerCase();
    if (!ftpUser) throw providerError('VALIDATION', 'ftpUser is required.');
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.ftp.delete_ftp',
        internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, ftpUser },
        ...this.ctx(context),
      },
      () => this.runtime.deleteFtpAccount(resolved.providerId, resolved.accountRef, ftpUser),
    );
    return { message: `FTP account ${ftpUser} deleted.`, data: { operationId: result.operationId } };
  }

  async ftpPassword(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const ftpUser = String(body.ftpUser ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    if (!ftpUser || password.length < 8) {
      throw providerError('VALIDATION', 'ftpUser and a password of at least 8 characters are required.');
    }
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.ftp.passwd',
        internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, ftpUser },
        ...this.ctx(context),
      },
      () => this.runtime.setFtpPassword(resolved.providerId, resolved.accountRef, ftpUser, password),
    );
    return { message: `Password updated for ${ftpUser}.`, data: { operationId: result.operationId } };
  }

  // ---------------------------------------------------------- domains ----

  async domainList(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.domains.list_domains',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef },
        ...this.ctx(context),
      },
      () => this.runtime.getDomains(resolved.providerId, resolved.accountRef),
    );
    return {
      message: `Domains loaded for ${resolved.accountRef}.`,
      data: {
        internalServiceId,
        domains: result.value,
        providerKind: row.providerKind,
        operationId: result.operationId,
      },
    };
  }

  async domainAdd(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const domain = String(body.domain ?? '').trim().toLowerCase();
    if (!domain || !domain.includes('.')) {
      throw providerError('VALIDATION', 'A valid domain is required.');
    }
    const kind = String(body.kind ?? 'Subdomain');
    const documentRoot =
      typeof body.documentRoot === 'string' ? body.documentRoot.trim() : undefined;
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const isAddon = kind === 'Addon';
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: isAddon ? 'uapi.addonDomain.addaddondomain' : 'uapi.subDomain.addsubdomain',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: {
          username: resolved.accountRef,
          domain,
          kind,
          documentRoot,
        },
        serviceEvent: {
          eventType: 'CONFIGURATION_CHANGED',
          title: `${kind} domain added`,
          description: `${kind} domain ${domain} added to ${resolved.accountRef}`,
          source: 'Admin',
          userId: resolved.subscription?.userId ?? null,
        },
        ...this.ctx(context),
      },
      async () => {
        if (isAddon) {
          await this.runtime.addAddonDomain(resolved.providerId, {
            username: resolved.accountRef,
            domain,
            documentRoot,
          });
        } else {
          await this.runtime.addSubdomain(resolved.providerId, {
            username: resolved.accountRef,
            domain,
            documentRoot,
          });
        }
      },
    );
    return {
      message: `${kind} domain ${domain} added for ${resolved.accountRef}.`,
      data: {
        internalServiceId,
        domain,
        kind,
        documentRoot,
        operationId: result.operationId,
      },
    };
  }

  async domainRemove(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const domain = String(body.domain ?? '').trim().toLowerCase();
    if (!domain) throw providerError('VALIDATION', 'Domain is required.');
    const kind = String(body.kind ?? 'Subdomain');
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const isAddon = kind === 'Addon';
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: isAddon ? 'uapi.addonDomain.deladdondomain' : 'uapi.subDomain.delsubdomain',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, domain, kind },
        serviceEvent: {
          eventType: 'CONFIGURATION_CHANGED',
          title: `${kind} domain removed`,
          description: `${kind} domain ${domain} removed from ${resolved.accountRef}`,
          source: 'Admin',
          userId: resolved.subscription?.userId ?? null,
        },
        ...this.ctx(context),
      },
      async () => {
        if (isAddon) {
          await this.runtime.removeAddonDomain(resolved.providerId, {
            username: resolved.accountRef,
            domain,
          });
        } else {
          await this.runtime.removeSubdomain(resolved.providerId, {
            username: resolved.accountRef,
            domain,
          });
        }
      },
    );
    return {
      message: `${kind} domain ${domain} removed for ${resolved.accountRef}.`,
      data: { internalServiceId, domain, kind, operationId: result.operationId },
    };
  }

  async domainDocumentRoot(
    body: Record<string, unknown>,
    context: AdminHostingActionContext,
  ) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const domain = String(body.domain ?? '').trim().toLowerCase();
    const documentRoot = String(body.documentRoot ?? '').trim();
    if (!domain) throw providerError('VALIDATION', 'Domain is required.');
    if (!documentRoot) throw providerError('VALIDATION', 'documentRoot is required.');
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.subDomain.changedocroot',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, domain, documentRoot },
        serviceEvent: {
          eventType: 'CONFIGURATION_CHANGED',
          title: 'Subdomain document root changed',
          description: `Document root for ${domain} changed to ${documentRoot}`,
          source: 'Admin',
          userId: resolved.subscription?.userId ?? null,
        },
        ...this.ctx(context),
      },
      () =>
        this.runtime.changeSubdomainDocumentRoot(resolved.providerId, {
          username: resolved.accountRef,
          domain,
          documentRoot,
        }),
    );
    return {
      message: `Document root for ${domain} updated.`,
      data: { internalServiceId, domain, documentRoot, operationId: result.operationId },
    };
  }

  // ----------------------------------------------------------- email ----

  async emailPassword(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!email.includes('@')) throw providerError('VALIDATION', 'Mailbox address is required.');
    const password = String(body.password ?? '');
    if (password.length < 8) {
      throw providerError('VALIDATION', 'Password must be at least 8 characters.');
    }
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.email.passwd_pop',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, email },
        ...this.ctx(context),
      },
      () =>
        this.runtime.setMailboxPassword(resolved.providerId, resolved.accountRef, email, password),
    );
    return {
      message: `Password updated for ${email}.`,
      data: { internalServiceId, email, operationId: result.operationId },
    };
  }

  async emailQuota(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!email.includes('@')) throw providerError('VALIDATION', 'Mailbox address is required.');
    const quotaMb = parseOptionalNumber(body.quotaMb);
    if (quotaMb === undefined) {
      throw providerError('VALIDATION', 'quotaMb is required.');
    }
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.email.edit_pop_quota',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, email, quotaMb },
        ...this.ctx(context),
      },
      () =>
        this.runtime.editMailboxQuota(resolved.providerId, {
          username: resolved.accountRef,
          email,
          quotaMb,
        }),
    );
    return {
      message: `Quota updated for ${email}.`,
      data: { internalServiceId, email, quotaMb, operationId: result.operationId },
    };
  }

  // ---------------------------------------------------------- database ----

  async databaseUserCreate(
    body: Record<string, unknown>,
    context: AdminHostingActionContext,
  ) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const dbUser = String(body.dbUser ?? '').trim().toLowerCase();
    if (!dbUser) throw providerError('VALIDATION', 'dbUser is required.');
    const password = String(body.password ?? '');
    if (password.length < 8) {
      throw providerError('VALIDATION', 'Password must be at least 8 characters.');
    }
    const dbName = typeof body.dbName === 'string' ? body.dbName.trim() : undefined;
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.mysql.create_user',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, dbUser, dbName },
        ...this.ctx(context),
      },
      () =>
        this.runtime.createDatabaseUser(resolved.providerId, {
          username: resolved.accountRef,
          dbUser,
          password,
        }),
    );
    return {
      message: `Database user ${dbUser} created.`,
      data: { internalServiceId, dbUser, dbName, operationId: result.operationId },
    };
  }

  async databaseUserDelete(
    body: Record<string, unknown>,
    context: AdminHostingActionContext,
  ) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const dbUser = String(body.dbUser ?? '').trim().toLowerCase();
    if (!dbUser) throw providerError('VALIDATION', 'dbUser is required.');
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.mysql.delete_user',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, dbUser },
        ...this.ctx(context),
      },
      () =>
        this.runtime.deleteDatabaseUser(resolved.providerId, {
          username: resolved.accountRef,
          dbUser,
        }),
    );
    return {
      message: `Database user ${dbUser} deleted.`,
      data: { internalServiceId, dbUser, operationId: result.operationId },
    };
  }

  async databaseInfo(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const dbName = String(body.dbName ?? '').trim();
    if (!dbName) throw providerError('VALIDATION', 'dbName is required.');
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.mysql.get_database_info',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, dbName },
        ...this.ctx(context),
      },
      () =>
        this.runtime.getDatabaseInfo(resolved.providerId, {
          username: resolved.accountRef,
          dbName,
        }),
    );
    return {
      message: `Database info loaded for ${dbName}.`,
      data: {
        internalServiceId,
        dbName,
        found: result.value.found,
        database: result.value.database,
        users: result.value.users,
        operationId: result.operationId,
      },
    };
  }

  // --------------------------------------------------------------- ftp ----

  async ftpHomedir(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const ftpUser = String(body.ftpUser ?? '').trim().toLowerCase();
    const homedir = String(body.homedir ?? '').trim();
    if (!ftpUser) throw providerError('VALIDATION', 'ftpUser is required.');
    if (!homedir) throw providerError('VALIDATION', 'homedir is required.');
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.ftp.set_homedir',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, ftpUser, homedir },
        ...this.ctx(context),
      },
      () =>
        this.runtime.setFtpHomedir(resolved.providerId, {
          username: resolved.accountRef,
          ftpUser,
          homedir,
        }),
    );
    return {
      message: `Home directory updated for ${ftpUser}.`,
      data: { internalServiceId, ftpUser, homedir, operationId: result.operationId },
    };
  }

  async ftpQuota(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const ftpUser = String(body.ftpUser ?? '').trim().toLowerCase();
    const quotaMb = parseOptionalNumber(body.quotaMb);
    if (!ftpUser) throw providerError('VALIDATION', 'ftpUser is required.');
    if (quotaMb === undefined) {
      throw providerError('VALIDATION', 'quotaMb is required.');
    }
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.ftp.set_quota',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, ftpUser, quotaMb },
        ...this.ctx(context),
      },
      () =>
        this.runtime.setFtpQuota(resolved.providerId, {
          username: resolved.accountRef,
          ftpUser,
          quotaMb,
        }),
    );
    return {
      message: `Quota updated for ${ftpUser}.`,
      data: { internalServiceId, ftpUser, quotaMb, operationId: result.operationId },
    };
  }

  // ---------------------------------------------------------------- ssl ----

  async sslVerify(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const domain = String(body.domain ?? resolved.domain);
    const ssl = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'uapi.ssl.status',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { username: resolved.accountRef, domain },
        ...this.ctx(context),
      },
      () => this.runtime.getSslInfo(resolved.providerId, resolved.accountRef, domain),
    );
    let autoSsl: boolean | null = null;
    let autoSslError: string | null = null;
    try {
      autoSsl = await this.runtime.getAutoSslEnabled(resolved.providerId, {
        username: resolved.accountRef,
        domain,
      });
    } catch (error) {
      autoSslError = normalizeProviderError(error).message;
    }
    return {
      message: `SSL status retrieved for ${domain}: ${ssl.value.status}.`,
      data: {
        internalServiceId,
        ssl: { ...ssl.value, autoSslEnabled: autoSsl ?? ssl.value.autoSslEnabled },
        autoSslError,
        operationId: ssl.operationId,
      },
    };
  }

  // ----------------------------------------------------------- JetBackup ----

  async restoreStatus(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const jobId = String(body.jobId ?? '').trim();
    if (!jobId) throw providerError('VALIDATION', 'jobId is required.');
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'jetbackup.getQueueItem',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { account: resolved.accountRef, jobId },
        ...this.ctx(context),
      },
      () =>
        this.runtime.getRestoreStatus(resolved.providerId, {
          accountRef: resolved.accountRef,
          jobId,
        }),
    );
    return {
      message: `Restore job ${jobId} is ${result.value.status}.`,
      data: {
        internalServiceId,
        jobId,
        status: result.value.status,
        progress: result.value.progress,
        operationId: result.operationId,
      },
    };
  }

  async restoreHistory(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const internalServiceId = resolved.service.internalServiceId ?? resolved.service.id;
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'jetbackup.listQueueItems',
        internalServiceId,
        providerAccountRef: resolved.accountRef,
        requestSummary: { account: resolved.accountRef },
        ...this.ctx(context),
      },
      () => this.runtime.listRestoreHistory(resolved.providerId, resolved.accountRef),
    );
    return {
      message: `Restore history loaded for ${resolved.accountRef}.`,
      data: {
        internalServiceId,
        history: result.value,
        operationId: result.operationId,
      },
    };
  }

  async listBackups(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'jetbackup.listBackupJobs',
        internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
        providerAccountRef: resolved.accountRef,
        requestSummary: { account: resolved.accountRef },
        ...this.ctx(context),
      },
      () => this.runtime.listBackups(resolved.providerId, resolved.accountRef),
    );
    return {
      message: `Backups loaded for ${resolved.accountRef}.`,
      data: { backups: result.value, operationId: result.operationId },
    };
  }

  async restoreBackup(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const backupRef = String(body.backupId ?? body.backupRef ?? '').trim();
    if (!backupRef) throw providerError('VALIDATION', 'backupId is required.');
    const scopeRaw = String(body.scope ?? 'full');
    const scope =
      scopeRaw === 'files' || scopeRaw === 'database' ? scopeRaw : 'full';
    const databaseName =
      typeof body.databaseName === 'string' ? body.databaseName.trim() : undefined;
    const providerId = resolved.providerId;
    const request = await this.prisma.orm.BackupRestoreRequest.create({
      providerId,
      internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
      providerAccountRef: resolved.accountRef,
      backupRef,
      scope,
      databaseName: databaseName ?? null,
      status: 'pending',
      actorType: 'admin',
      actorId: `${context.staffId}:${context.actor}`,
    });
    try {
      const result = await this.operations.run(
        {
          providerId,
          providerKind: 'plus_datacenter',
          operation: 'jetbackup.restoreBackup',
          internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
          providerAccountRef: resolved.accountRef,
          requestSummary: { backupRef, scope },
          ...this.ctx(context),
        },
        () =>
          this.runtime.restoreBackup(providerId, {
            accountRef: resolved.accountRef,
            backupRef,
            scope,
            databaseName,
          }),
      );
      await this.prisma.orm.BackupRestoreRequest.where({ id: request.id }).update({
        status: 'submitted',
        providerResponse: result.value as any,
        completedAt: Temporal.Now.instant(),
      });
      return {
        message: `Restore submitted for backup ${backupRef}.`,
        data: { requestId: request.id, result: result.value, operationId: result.operationId },
      };
    } catch (error) {
      const normalized = isProviderError(error) ? error : null;
      await this.prisma.orm.BackupRestoreRequest.where({ id: request.id }).update({
        status: 'failed',
        errorCode: normalized?.code ?? 'PROVIDER_UNAVAILABLE',
        errorMessage: normalized?.message ?? 'Restore failed',
        completedAt: Temporal.Now.instant(),
      });
      throw error;
    }
  }

  async downloadBackup(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const resolved = await this.resolveService(String(body.serviceId ?? ''));
    const backupRef = String(body.backupId ?? body.backupRef ?? '').trim();
    if (!backupRef) throw providerError('VALIDATION', 'backupId is required.');
    const row = await this.runtime.getProviderRow(resolved.providerId);
    const result = await this.operations.run(
      {
        providerId: resolved.providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'jetbackup.downloadBackup',
        internalServiceId: resolved.service.internalServiceId ?? resolved.service.id,
        providerAccountRef: resolved.accountRef,
        requestSummary: { backupRef },
        ...this.ctx(context),
      },
      () =>
        this.runtime.downloadBackup(resolved.providerId, {
          accountRef: resolved.accountRef,
          backupRef,
        }),
    );
    return {
      message: 'Backup download URL generated.',
      data: { url: result.value.url, operationId: result.operationId },
    };
  }

  // ------------------------------------------------------- recovery ----

  /**
   * Reconciles provider operations with local Virtanis state:
   *  - marks stale `running` operations as interrupted/failed;
   *  - relinks successful `whm.createacct` operations whose local
   *    HostingService row was never persisted (for example after a crash
   *    between the provider call and local persistence).
   */
  async reconcileOperations(
    body: Record<string, unknown>,
    context: AdminHostingActionContext,
  ) {
    const interrupted =
      typeof (this.operations as any).recoverStaleOperations === 'function'
        ? await this.operations.recoverStaleOperations()
        : { recovered: 0, operationIds: [] as string[] };

    const operations = await this.prisma.orm.ProviderOperation.where({
      operation: 'whm.createacct',
      status: 'succeeded',
    }).all();
    const recovered: Array<Record<string, unknown>> = [];
    for (const op of operations) {
      if (!op.internalServiceId) continue;
      const subscription = await this.prisma.orm.Subscription.where({
        uuid: op.internalServiceId,
      }).first();
      if (!subscription) continue;
      const existingServices = await this.prisma.orm.HostingService.where({
        subscriptionId: subscription.id,
      }).all();
      const username = String(op.providerAccountRef ?? '').trim();
      const existingService = existingServices.find(
        (svc: any) =>
          (svc.internalServiceId && svc.internalServiceId === op.internalServiceId) ||
          (username && svc.providerRef === username),
      );
      if (existingService) {
        if (subscription.status !== 'Active' || (username && subscription.username !== username)) {
          await this.prisma.orm.Subscription.where({ id: subscription.id }).update({
            status: 'Active',
            ...(username ? { username } : {}),
            updatedAt: new Date(),
          });
        }
        continue;
      }
      const request =
        op.requestSummary && typeof op.requestSummary === 'object'
          ? (op.requestSummary as Record<string, unknown>)
          : {};
      const response =
        op.responseSummary && typeof op.responseSummary === 'object'
          ? (op.responseSummary as Record<string, unknown>)
          : {};
      const accountUsername = String(username || request.username || '').trim();
      const domain = String(request.domain || subscription.domain || '').trim();
      if (!accountUsername || !domain) continue;
      let provider: any = null;
      if (op.providerId) {
        try {
          provider = await this.runtime.getProviderRow(op.providerId);
        } catch {
          provider = null;
        }
      }
      const providerId = op.providerId ?? provider?.id ?? null;
      let panelHost = '';
      try {
        panelHost = provider?.endpoint ? new URL(provider.endpoint).hostname : '';
      } catch {
        panelHost = '';
      }
      const packageName = String(
        request.packageName || response.packageName || '',
      );
      const service = await this.prisma.orm.HostingService.create({
        subscriptionId: subscription.id,
        serviceType: 'WEBSITE',
        name: domain,
        status: 'Active',
        providerId,
        providerRef: accountUsername,
        internalServiceId: op.internalServiceId,
        config: {
          provider: provider?.providerKind ?? op.providerKind ?? 'plus_datacenter',
          username: accountUsername,
          packageName,
          serverName:
            String(response.serverName || '') ||
            provider?.defaultServer ||
            panelHost,
          ipAddress: response.ipAddress ?? null,
          controlPanelUrl: panelHost ? `${panelHost}:2083` : null,
          planId: subscription.planId ?? null,
        } as any,
        metadata: {
          source: 'reconcile',
          actor: context.actor,
          recoveredFromOperationId: op.id,
        } as any,
      });
      await this.prisma.orm.Subscription.where({ id: subscription.id }).update({
        status: 'Active',
        username: accountUsername,
        updatedAt: new Date(),
      });
      await this.operations.recordServiceEvent(
        service.id,
        {
          providerId,
          providerKind: provider?.providerKind ?? op.providerKind ?? 'plus_datacenter',
          operation: 'whm.createacct',
          internalServiceId: op.internalServiceId,
          providerAccountRef: accountUsername,
          serviceEvent: {
            eventType: 'PROVISIONING_COMPLETED',
            title: 'Hosting account recovered',
            description: `Recovered ${accountUsername} for ${domain} from provider operation ${op.id}`,
            source: 'Admin',
            userId: subscription.userId ?? null,
          },
        },
        'Success',
        undefined,
        op.id,
      );
      recovered.push({
        operationId: op.id,
        hostingServiceId: service.id,
        internalServiceId: op.internalServiceId,
        username: accountUsername,
        domain,
      });
    }

    return {
      message: `Recovery complete: ${interrupted.recovered} interrupted operation(s) marked failed, ${recovered.length} provider account(s) relinked.`,
      data: { interrupted, recovered },
    };
  }
}
