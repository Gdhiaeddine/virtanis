import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';
import { PrismaService } from '../prisma/prisma.service.js';
import { hashPassword } from '../auth/session.js';
import { mapPlanToPanelPackage } from '../lib/hosting-plans.js';
import { ProviderRuntimeService } from '../lib/providers/provider-runtime.service.js';
import { ProviderOperationService } from '../lib/providers/provider-operation.service.js';
import { providerError, isProviderError } from '../lib/providers/provider-errors.js';
import type { NormalizedDnsRecordInput } from '../lib/providers/plus-provider.types.js';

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

  async createPackage(body: Record<string, unknown>, context: AdminHostingActionContext) {
    const providerId = await this.resolveProviderId(body.providerId as string);
    const name = String(body.name ?? '').trim();
    if (!name) throw providerError('VALIDATION', 'Package name is required.');
    const row = await this.runtime.getProviderRow(providerId);
    const input = {
      name,
      diskMb: parseOptionalNumber(body.diskMb),
      bandwidthMb: parseOptionalNumber(body.bandwidthMb),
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
    const packageName =
      String(body.packageName ?? '').trim() ||
      mapPlanToPanelPackage(planId).packageName;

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
          planId,
          planName: `${mapPlanToPanelPackage(planId).packageName} (Admin)`,
          category: 'web',
          domain,
          status: 'Pending',
          priceDzd: '0',
          billingPeriod: 'month',
          renewsAt: now.add({ months: 1 }),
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
    const created = await this.operations.run(
      {
        providerId,
        providerKind: row.providerKind ?? 'plus_datacenter',
        operation: 'whm.createacct',
        internalServiceId,
        providerAccountRef: username,
        requestSummary: { domain, username, packageName },
        serviceEvent: {
          eventType: 'PROVISIONING_COMPLETED',
          title: 'Hosting account provisioned',
          description: `Account ${username} created for ${domain} (${packageName})`,
          source: 'Admin',
          userId: subscription.userId,
        },
        ...this.ctx(context),
      },
      () =>
        this.runtime.createAccount(providerId, {
          username,
          domain,
          email,
          plan: packageName,
          password: typeof body.password === 'string' ? body.password : undefined,
        }),
    );

    const result = created.value;
    const config = {
      provider: 'plus_datacenter',
      username,
      packageName,
      serverName: result.serverName || row.defaultServer || '',
      ipAddress: result.ipAddress,
      controlPanelUrl: `${new URL(row.endpoint).hostname}:2083`,
      planId,
    };
    const service = await this.prisma.orm.HostingService.create({
      subscriptionId: subscription.id,
      serviceType: 'WEBSITE',
      name: domain,
      status: 'Active',
      providerId,
      providerRef: username,
      internalServiceId,
      config: config as any,
      metadata: {
        source: 'admin',
        actor: context.actor,
      } as any,
    });
    await this.prisma.orm.Subscription.where({ id: subscription.id }).update({
      status: 'Active',
      username,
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

    return {
      message: `Hosting account ${username} (${domain}) provisioned on ${row.name}.`,
      data: {
        internalServiceId,
        hostingServiceId: service.id,
        subscriptionUuid: subscription.uuid,
        providerId,
        username,
        domain,
        packageName,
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
    const [mailboxes, forwarders] = await Promise.all([
      this.runtime.listMailboxes(resolved.providerId, resolved.accountRef),
      this.runtime.listForwarders(resolved.providerId, resolved.accountRef).catch(() => []),
    ]);
    return {
      message: `Email resources loaded for ${resolved.accountRef}.`,
      data: { mailboxes, forwarders, providerKind: row.providerKind },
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
    const adapter = await this.runtime.getAdapter(resolved.providerId);
    const data = await adapter.listDatabasesAndUsers(resolved.accountRef);
    return {
      message: `Databases loaded for ${resolved.accountRef}.`,
      data: { ...data, providerKind: row.providerKind },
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
    const accounts = await this.runtime.listFtpAccounts(resolved.providerId, resolved.accountRef);
    return {
      message: `FTP accounts loaded for ${resolved.accountRef}.`,
      data: { accounts },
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
}
