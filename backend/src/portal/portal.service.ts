import crypto from 'node:crypto';
import { HttpException, Inject, Injectable, Optional } from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';
import type { SessionPayload } from '../auth/session.js';
import {
  sendPaymentReceiptEmail,
  sendTicketNotificationEmail,
} from '../lib/mailer.js';
import type { IDnsProvider } from '../lib/providers/dns-provider.interface.js';
import type { IHostingPanel } from '../lib/providers/hosting-panel.interface.js';
import type { IVpsHypervisor } from '../lib/providers/vps-hypervisor.interface.js';
import {
  DNS_PROVIDER,
  HOSTING_PANEL,
  VPS_HYPERVISOR,
} from '../lib/providers/providers.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProviderRuntimeService } from '../lib/providers/provider-runtime.service.js';
import { ProviderOperationService } from '../lib/providers/provider-operation.service.js';
import { providerError, normalizeProviderError } from '../lib/providers/provider-errors.js';
import type { SsoTarget, UsageMetric } from '../lib/providers/plus-provider.types.js';
import type { ActionPayload } from './portal.dto.js';
import {
  addActivity,
  makePortalTicket,
  validateDnsRecordInput,
} from './portal.helpers.js';
import { PortalRepository } from './portal.repository.js';
import { NotificationsService } from './notifications.service.js';

@Injectable()
export class PortalService {
  constructor(
    private readonly portalRepository: PortalRepository,
    @Inject(DNS_PROVIDER) private readonly dnsProvider: IDnsProvider,
    @Inject(HOSTING_PANEL) private readonly hostingPanel: IHostingPanel,
    @Inject(VPS_HYPERVISOR) private readonly vpsHypervisor: IVpsHypervisor,
    private readonly prisma: PrismaService,
    private readonly providerRuntime: ProviderRuntimeService,
    private readonly providerOperations: ProviderOperationService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  private async resolveNumericUser(session: SessionPayload): Promise<number> {
    const parsed = Number(session.userId);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
    const user = await this.prisma.orm.User.where({ uuid: session.userId }).first();
    if (!user) throw providerError('NOT_FOUND', 'User account not found.');
    return user.id;
  }

  /**
   * Resolves a hosting subscription strictly owned by the authenticated
   * customer and linked to a provider account. All Phase 4 portal actions use
   * this ownership boundary before touching the provider.
   */
  private async resolveOwnedHosting(session: SessionPayload, hostingId: string) {
    const numericUserId = await this.resolveNumericUser(session);
    if (!hostingId || !hostingId.trim()) {
      throw providerError('VALIDATION', 'hostingId is required.');
    }
    const id = hostingId.trim();
    let subscription: any = await this.prisma.orm.Subscription.where({
      uuid: id,
      userId: numericUserId,
    }).first();
    let service: any = null;
    if (subscription) {
      const rows = await this.prisma.orm.HostingService.where({
        subscriptionId: subscription.id,
      }).all();
      service =
        rows.find(
          (row: any) =>
            row.serviceType === 'WEBSITE' && row.providerId && row.providerRef,
        ) ??
        rows.find((row: any) => row.providerId && row.providerRef) ??
        rows[0] ??
        null;
    }
    if (!service) {
      const row = await this.prisma.orm.HostingService.where({ id }).first();
      if (row) {
        const sub = await this.prisma.orm.Subscription.where({
          id: row.subscriptionId,
        }).first();
        if (sub && sub.userId === numericUserId) {
          service = row;
          subscription = sub;
        }
      }
    }
    if (!service || !subscription || subscription.userId !== numericUserId) {
      throw providerError('NOT_FOUND', 'Hosting service not found.');
    }
    if (!service.providerId || !service.providerRef) {
      throw providerError(
        'UNSUPPORTED',
        'This hosting service is not linked to a provider account.',
      );
    }
    const provider = await this.providerRuntime.getProviderRow(service.providerId);
    return {
      numericUserId,
      service,
      subscription,
      providerId: service.providerId as number,
      providerKind: (provider?.providerKind ?? 'plus_datacenter') as string,
      accountRef: service.providerRef as string,
      domain: service.name as string,
      internalServiceId:
        (service.internalServiceId as string | null) ?? subscription.uuid,
    };
  }

  private async persistUsageSnapshot(
    serviceId: string,
    metrics: UsageMetric[],
    source: string,
  ): Promise<void> {
    const recordedAt = Temporal.Now.instant();
    for (const metric of metrics) {
      const existing = await this.prisma.orm.ServiceUsage.where({
        serviceId,
        metric: metric.metric,
        recordedAt,
      }).first();
      if (existing) continue;
      await this.prisma.orm.ServiceUsage.create({
        serviceId,
        metric: metric.metric,
        value: metric.available && metric.value !== null ? metric.value : 0,
        unit: metric.unit,
        available: metric.available,
        unavailableReason: metric.available
          ? null
          : metric.reason ?? 'Unavailable from provider',
        source: metric.source ?? source,
        recordedAt,
      });
    }
  }

  private async getUsageHistory(serviceId: string) {
    const rows = await this.prisma.orm.ServiceUsage.where({ serviceId }).all();
    return [...rows]
      .sort((a: any, b: any) =>
        String(b.recordedAt).localeCompare(String(a.recordedAt)),
      )
      .map((row: any) => ({
        id: row.id,
        metric: row.metric,
        value: row.value,
        unit: row.unit,
        available: row.available,
        unavailableReason: row.unavailableReason ?? null,
        source: row.source ?? null,
        recordedAt: String(row.recordedAt),
      }));
  }

  private async getHostingHistory(
    ctx: Awaited<ReturnType<PortalService['resolveOwnedHosting']>>,
  ) {
    const events = await this.prisma.orm.ServiceEvent.where({
      serviceId: ctx.service.id,
    }).all();
    const operations = await this.prisma.orm.ProviderOperation.where({
      internalServiceId: ctx.internalServiceId,
    }).all();
    const restores = await this.prisma.orm.BackupRestoreRequest.where({
      internalServiceId: ctx.internalServiceId,
    }).all();
    return {
      events: [...events]
        .sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map((event: any) => ({
          id: event.id,
          eventType: event.eventType,
          title: event.title,
          description: event.description ?? null,
          severity: event.severity,
          source: event.source,
          createdAt: String(event.createdAt),
        })),
      operations: [...operations]
        .sort((a: any, b: any) => String(b.startedAt).localeCompare(String(a.startedAt)))
        .slice(0, 100)
        .map((op: any) => ({
          id: op.id,
          operation: op.operation,
          status: op.status,
          attempts: op.attempts,
          errorCode: op.errorCode ?? null,
          errorMessage: op.errorMessage ?? null,
          startedAt: String(op.startedAt),
          completedAt: op.completedAt ? String(op.completedAt) : null,
          durationMs: op.durationMs ?? null,
        })),
      restores: [...restores]
        .sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map((req: any) => ({
          id: req.id,
          backupRef: req.backupRef,
          scope: req.scope,
          databaseName: req.databaseName ?? null,
          status: req.status,
          errorCode: req.errorCode ?? null,
          errorMessage: req.errorMessage ?? null,
          createdAt: String(req.createdAt),
          completedAt: req.completedAt ? String(req.completedAt) : null,
        })),
    };
  }

  private async executePhase4Action(
    session: SessionPayload,
    body: ActionPayload,
  ): Promise<{ message: string; data?: unknown }> {
    const actorContext = {
      actorType: 'customer',
      actorId: session.userId,
    };
    switch (body.action) {
      case 'hosting.usage': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const result = await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.usage',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, domain: ctx.domain },
            ...actorContext,
          },
          () => this.providerRuntime.getUsage(ctx.providerId, ctx.accountRef, ctx.domain),
        );
        await this.persistUsageSnapshot(
          ctx.service.id,
          result.value.metrics,
          result.value.source,
        );
        const history = await this.getUsageHistory(ctx.service.id);
        return {
          message: `Usage refreshed for ${ctx.domain}.`,
          data: { current: result.value, history },
        };
      }

      case 'hosting.sslStatus': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const domain = body.domain?.trim() || ctx.domain;
        const result = await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.ssl.status',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, domain },
            ...actorContext,
          },
          () => this.providerRuntime.getSslInfo(ctx.providerId, ctx.accountRef, domain),
        );
        return { message: `SSL status loaded for ${domain}.`, data: { ssl: result.value } };
      }

      case 'hosting.sslEnable': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const domain = body.domain?.trim() || ctx.domain;
        await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'whm.start_autossl_check',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, domain },
            serviceEvent: {
              eventType: 'SSL_ISSUED',
              title: 'AutoSSL check requested',
              description: `AutoSSL requested for ${domain}`,
              severity: 'Info',
              source: 'User',
              userId: ctx.numericUserId,
            },
            ...actorContext,
          },
          () => this.providerRuntime.enableAutoSsl(ctx.providerId, ctx.accountRef),
        );
        return { message: `AutoSSL requested for ${domain}.`, data: { domain } };
      }

      case 'hosting.sslInstall': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const domain = body.domain.trim().toLowerCase();
        if (!domain) throw providerError('VALIDATION', 'Domain is required.');
        if (!body.cert.trim() || !body.key.trim()) {
          throw providerError('VALIDATION', 'Certificate and private key are required.');
        }
        await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.ssl.install_ssl',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, domain },
            ...actorContext,
          },
          () =>
            this.providerRuntime.installSsl(ctx.providerId, {
              username: ctx.accountRef,
              domain,
              cert: body.cert,
              key: body.key,
              cabundle: body.cabundle,
            }),
        );
        return { message: `SSL certificate installed for ${domain}.`, data: { domain } };
      }

      case 'hosting.backupsList': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const caps = await this.providerRuntime.getCapabilities(ctx.providerId);
        if (!caps.jetbackup || !caps.jetbackupResellerVerified) {
          throw providerError(
            'UNSUPPORTED',
            'Backups are not enabled for this hosting account.',
          );
        }
        const result = await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'jetbackup.listBackupJobs',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { account: ctx.accountRef },
            ...actorContext,
          },
          () => this.providerRuntime.listBackups(ctx.providerId, ctx.accountRef),
        );
        return {
          message: `Backups loaded for ${ctx.accountRef}.`,
          data: {
            backups: result.value,
            restoreAvailable: caps.backupRestore,
            downloadAvailable: caps.backupDownload,
          },
        };
      }

      case 'hosting.backupRestore': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const backupRef = body.backupId.trim();
        if (!backupRef) throw providerError('VALIDATION', 'backupId is required.');
        const scope =
          body.scope === 'files' || body.scope === 'database' ? body.scope : 'full';
        const request = await this.prisma.orm.BackupRestoreRequest.create({
          providerId: ctx.providerId,
          internalServiceId: ctx.internalServiceId,
          providerAccountRef: ctx.accountRef,
          backupRef,
          scope,
          databaseName: body.databaseName?.trim() || null,
          status: 'pending',
          actorType: 'customer',
          actorId: session.userId,
        });
        try {
          const result = await this.providerOperations.run(
            {
              providerId: ctx.providerId,
              providerKind: ctx.providerKind,
              operation: 'jetbackup.restoreBackup',
              internalServiceId: ctx.internalServiceId,
              providerAccountRef: ctx.accountRef,
              requestSummary: { backupRef, scope },
              ...actorContext,
            },
            () =>
              this.providerRuntime.restoreBackup(ctx.providerId, {
                accountRef: ctx.accountRef,
                backupRef,
                scope,
                databaseName: body.databaseName?.trim() || undefined,
              }),
          );
          await this.prisma.orm.BackupRestoreRequest.where({ id: request.id }).update({
            status: 'submitted',
            providerResponse: result.value as any,
            completedAt: Temporal.Now.instant(),
          });
          return {
            message: `Restore submitted for backup ${backupRef}.`,
            data: { requestId: request.id, result: result.value },
          };
        } catch (error) {
          const normalized = normalizeProviderError(error);
          await this.prisma.orm.BackupRestoreRequest.where({ id: request.id }).update({
            status: 'failed',
            errorCode: normalized.code,
            errorMessage: normalized.message,
            completedAt: Temporal.Now.instant(),
          });
          throw error;
        }
      }

      case 'hosting.backupDownload': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const backupRef = body.backupId.trim();
        if (!backupRef) throw providerError('VALIDATION', 'backupId is required.');
        const result = await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'jetbackup.downloadBackup',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { backupRef },
            ...actorContext,
          },
          () =>
            this.providerRuntime.downloadBackup(ctx.providerId, {
              accountRef: ctx.accountRef,
              backupRef,
            }),
        );
        return {
          message: 'Backup download URL generated.',
          data: { url: result.value.url },
        };
      }

      case 'hosting.domainList': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const result = await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.domains.list_domains',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef },
            ...actorContext,
          },
          () => this.providerRuntime.getDomains(ctx.providerId, ctx.accountRef),
        );
        return {
          message: `Domains loaded for ${ctx.accountRef}.`,
          data: { domains: result.value },
        };
      }

      case 'hosting.domainAdd': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const domain = String(body.domain ?? '').trim().toLowerCase();
        if (!domain || !domain.includes('.')) {
          throw providerError('VALIDATION', 'A valid domain is required.');
        }
        const kind = String(body.kind ?? 'Subdomain');
        const documentRoot =
          typeof body.documentRoot === 'string' ? body.documentRoot.trim() : undefined;
        const isAddon = kind === 'Addon';
        await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: isAddon
              ? 'uapi.addonDomain.addaddondomain'
              : 'uapi.subDomain.addsubdomain',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, domain, kind, documentRoot },
            ...actorContext,
          },
          async () => {
            if (isAddon) {
              await this.providerRuntime.addAddonDomain(ctx.providerId, {
                username: ctx.accountRef,
                domain,
                documentRoot,
              });
            } else {
              await this.providerRuntime.addSubdomain(ctx.providerId, {
                username: ctx.accountRef,
                domain,
                documentRoot,
              });
            }
          },
        );
        return {
          message: `${kind} domain ${domain} added.`,
          data: { domain, kind, documentRoot },
        };
      }

      case 'hosting.domainRemove': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const domain = String(body.domain ?? '').trim().toLowerCase();
        if (!domain) throw providerError('VALIDATION', 'Domain is required.');
        const kind = String(body.kind ?? 'Subdomain');
        const isAddon = kind === 'Addon';
        await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: isAddon
              ? 'uapi.addonDomain.deladdondomain'
              : 'uapi.subDomain.delsubdomain',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, domain, kind },
            ...actorContext,
          },
          async () => {
            if (isAddon) {
              await this.providerRuntime.removeAddonDomain(ctx.providerId, {
                username: ctx.accountRef,
                domain,
              });
            } else {
              await this.providerRuntime.removeSubdomain(ctx.providerId, {
                username: ctx.accountRef,
                domain,
              });
            }
          },
        );
        return {
          message: `${kind} domain ${domain} removed.`,
          data: { domain, kind },
        };
      }

      case 'hosting.domainDocumentRoot': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const domain = String(body.domain ?? '').trim().toLowerCase();
        const documentRoot = String(body.documentRoot ?? '').trim();
        if (!domain) throw providerError('VALIDATION', 'Domain is required.');
        if (!documentRoot) throw providerError('VALIDATION', 'documentRoot is required.');
        await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.subDomain.changedocroot',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, domain, documentRoot },
            ...actorContext,
          },
          () =>
            this.providerRuntime.changeSubdomainDocumentRoot(ctx.providerId, {
              username: ctx.accountRef,
              domain,
              documentRoot,
            }),
        );
        return {
          message: `Document root for ${domain} updated.`,
          data: { domain, documentRoot },
        };
      }

      case 'hosting.emailPassword': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const email = String(body.email ?? '').trim().toLowerCase();
        if (!email.includes('@')) {
          throw providerError('VALIDATION', 'Mailbox address is required.');
        }
        const password = String(body.password ?? '');
        if (password.length < 8) {
          throw providerError('VALIDATION', 'Password must be at least 8 characters.');
        }
        await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.email.passwd_pop',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, email },
            ...actorContext,
          },
          () =>
            this.providerRuntime.setMailboxPassword(
              ctx.providerId,
              ctx.accountRef,
              email,
              password,
            ),
        );
        return { message: `Password updated for ${email}.`, data: { email } };
      }

      case 'hosting.emailQuota': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const email = String(body.email ?? '').trim().toLowerCase();
        if (!email.includes('@')) {
          throw providerError('VALIDATION', 'Mailbox address is required.');
        }
        const quotaMb = Number(body.quotaMb);
        if (!Number.isFinite(quotaMb) || quotaMb < 0) {
          throw providerError('VALIDATION', 'quotaMb is required.');
        }
        await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.email.edit_pop_quota',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, email, quotaMb },
            ...actorContext,
          },
          () =>
            this.providerRuntime.editMailboxQuota(ctx.providerId, {
              username: ctx.accountRef,
              email,
              quotaMb,
            }),
        );
        return {
          message: `Quota updated for ${email}.`,
          data: { email, quotaMb },
        };
      }

      case 'hosting.databaseInfo': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const dbName = String(body.dbName ?? '').trim();
        if (!dbName) throw providerError('VALIDATION', 'dbName is required.');
        const result = await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.mysql.get_database_info',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, dbName },
            ...actorContext,
          },
          () =>
            this.providerRuntime.getDatabaseInfo(ctx.providerId, {
              username: ctx.accountRef,
              dbName,
            }),
        );
        return {
          message: `Database info loaded for ${dbName}.`,
          data: {
            dbName,
            found: result.value.found,
            database: result.value.database,
            users: result.value.users,
          },
        };
      }

      case 'hosting.databaseUserCreate': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const dbUser = String(body.dbUser ?? '').trim().toLowerCase();
        if (!dbUser) throw providerError('VALIDATION', 'dbUser is required.');
        const password = String(body.password ?? '');
        if (password.length < 8) {
          throw providerError('VALIDATION', 'Password must be at least 8 characters.');
        }
        await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.mysql.create_user',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, dbUser, dbName: body.dbName },
            ...actorContext,
          },
          () =>
            this.providerRuntime.createDatabaseUser(ctx.providerId, {
              username: ctx.accountRef,
              dbUser,
              password,
            }),
        );
        return {
          message: `Database user ${dbUser} created.`,
          data: { dbUser, dbName: body.dbName },
        };
      }

      case 'hosting.databaseUserDelete': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const dbUser = String(body.dbUser ?? '').trim().toLowerCase();
        if (!dbUser) throw providerError('VALIDATION', 'dbUser is required.');
        await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.mysql.delete_user',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, dbUser },
            ...actorContext,
          },
          () =>
            this.providerRuntime.deleteDatabaseUser(ctx.providerId, {
              username: ctx.accountRef,
              dbUser,
            }),
        );
        return {
          message: `Database user ${dbUser} deleted.`,
          data: { dbUser },
        };
      }

      case 'hosting.ftpHomedir': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const ftpUser = String(body.ftpUser ?? '').trim().toLowerCase();
        const homedir = String(body.homedir ?? '').trim();
        if (!ftpUser) throw providerError('VALIDATION', 'ftpUser is required.');
        if (!homedir) throw providerError('VALIDATION', 'homedir is required.');
        await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.ftp.set_homedir',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, ftpUser, homedir },
            ...actorContext,
          },
          () =>
            this.providerRuntime.setFtpHomedir(ctx.providerId, {
              username: ctx.accountRef,
              ftpUser,
              homedir,
            }),
        );
        return {
          message: `Home directory updated for ${ftpUser}.`,
          data: { ftpUser, homedir },
        };
      }

      case 'hosting.ftpQuota': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const ftpUser = String(body.ftpUser ?? '').trim().toLowerCase();
        const quotaMb = Number(body.quotaMb);
        if (!ftpUser) throw providerError('VALIDATION', 'ftpUser is required.');
        if (!Number.isFinite(quotaMb) || quotaMb < 0) {
          throw providerError('VALIDATION', 'quotaMb is required.');
        }
        await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.ftp.set_quota',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, ftpUser, quotaMb },
            ...actorContext,
          },
          () =>
            this.providerRuntime.setFtpQuota(ctx.providerId, {
              username: ctx.accountRef,
              ftpUser,
              quotaMb,
            }),
        );
        return {
          message: `Quota updated for ${ftpUser}.`,
          data: { ftpUser, quotaMb },
        };
      }

      case 'hosting.sslVerify': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const domain = String(body.domain ?? ctx.domain);
        const ssl = await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.ssl.status',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, domain },
            ...actorContext,
          },
          () =>
            this.providerRuntime.getSslInfo(ctx.providerId, ctx.accountRef, domain),
        );
        let autoSsl: boolean | null = null;
        let autoSslError: string | null = null;
        try {
          autoSsl = await this.providerRuntime.getAutoSslEnabled(ctx.providerId, {
            username: ctx.accountRef,
            domain,
          });
        } catch (error) {
          autoSslError = normalizeProviderError(error).message;
        }
        return {
          message: `SSL status retrieved for ${domain}: ${ssl.value.status}.`,
          data: {
            ssl: { ...ssl.value, autoSslEnabled: autoSsl ?? ssl.value.autoSslEnabled },
            autoSslError,
          },
        };
      }

      case 'hosting.restoreStatus': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const jobId = String(body.jobId ?? '').trim();
        if (!jobId) throw providerError('VALIDATION', 'jobId is required.');
        const result = await this.providerRuntime.getRestoreStatus(ctx.providerId, {
          accountRef: ctx.accountRef,
          jobId,
        });
        return {
          message: `Restore job ${jobId} is ${result.status}.`,
          data: { jobId, status: result.status, progress: result.progress },
        };
      }

      case 'hosting.restoreHistory': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const result = await this.providerRuntime.listRestoreHistory(
          ctx.providerId,
          ctx.accountRef,
        );
        return {
          message: `Restore history loaded for ${ctx.accountRef}.`,
          data: { history: result },
        };
      }

      case 'hosting.sso': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const targets: SsoTarget[] = ['panel', 'webmail', 'phpmyadmin'];
        const target = targets.includes(body.target as SsoTarget)
          ? (body.target as SsoTarget)
          : null;
        if (!target) throw providerError('VALIDATION', 'Invalid SSO target.');
        const rawToken = crypto.randomBytes(32).toString('base64url');
        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const expiresAt = Temporal.Now.instant().add({ seconds: 90 });
        await this.prisma.orm.ProviderSsoTicket.create({
          tokenHash,
          userId: ctx.numericUserId,
          hostingServiceId: ctx.service.id,
          providerId: ctx.providerId,
          accountRef: ctx.accountRef,
          target,
          expiresAt,
        });
        return {
          message: `One-time ${target} session link created.`,
          data: {
            redirectPath: `/api/portal/sso/${rawToken}`,
            expiresAt: expiresAt.toString(),
            expiresInSeconds: 90,
          },
        };
      }

      case 'hosting.history': {
        const ctx = await this.resolveOwnedHosting(session, body.hostingId);
        const history = await this.getHostingHistory(ctx);
        return {
          message: 'Hosting history loaded.',
          data: history,
        };
      }

      default:
        throw providerError('UNSUPPORTED', 'Unsupported action');
    }
  }

  async getHostingPhase4(session: SessionPayload, hostingId: string) {
    const ctx = await this.resolveOwnedHosting(session, hostingId);
    const capabilities = await this.providerRuntime.getCapabilities(ctx.providerId);
    const providerRow = await this.providerRuntime.getProviderRow(ctx.providerId).catch(() => null);
    const history = await this.getHostingHistory(ctx);
    let usageHistory = await this.getUsageHistory(ctx.service.id);
    let usage: unknown = null;
    let usageError: string | null = null;
    if (capabilities.usage) {
      try {
        const result = await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.usage',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, domain: ctx.domain },
            actorType: 'customer',
            actorId: session.userId,
          },
          () => this.providerRuntime.getUsage(ctx.providerId, ctx.accountRef, ctx.domain),
        );
        await this.persistUsageSnapshot(ctx.service.id, result.value.metrics, result.value.source);
        usage = result.value;
        usageHistory = await this.getUsageHistory(ctx.service.id);
      } catch (error) {
        usageError = normalizeProviderError(error).message;
      }
    }
    let ssl: unknown = null;
    let sslError: string | null = null;
    if (capabilities.ssl) {
      try {
        const sslResult = await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'uapi.ssl.status',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { username: ctx.accountRef, domain: ctx.domain },
            actorType: 'customer',
            actorId: session.userId,
          },
          () =>
            this.providerRuntime.getSslInfo(
              ctx.providerId,
              ctx.accountRef,
              ctx.domain,
            ),
        );
        ssl = sslResult.value;
      } catch (error) {
        sslError = normalizeProviderError(error).message;
      }
    }
    let backups: unknown[] = [];
    let backupError: string | null = null;
    const backupsEnabled = capabilities.jetbackup && capabilities.jetbackupResellerVerified;
    if (backupsEnabled) {
      try {
        const backupResult = await this.providerOperations.run(
          {
            providerId: ctx.providerId,
            providerKind: ctx.providerKind,
            operation: 'jetbackup.listBackupJobs',
            internalServiceId: ctx.internalServiceId,
            providerAccountRef: ctx.accountRef,
            requestSummary: { account: ctx.accountRef },
            actorType: 'customer',
            actorId: session.userId,
          },
          () => this.providerRuntime.listBackups(ctx.providerId, ctx.accountRef),
        );
        backups = backupResult.value;
      } catch (error) {
        backupError = normalizeProviderError(error).message;
      }
    }

    let domains: unknown[] = [];
    let domainsError: string | null = null;
    if (capabilities.uapi) {
      try {
        domains = await this.providerRuntime.getDomains(ctx.providerId, ctx.accountRef);
      } catch (error) {
        domainsError = normalizeProviderError(error).message;
      }
    }

    let email: unknown = null;
    let emailError: string | null = null;
    if (capabilities.uapi) {
      try {
        const [mailboxes, forwarders] = await Promise.all([
          this.providerRuntime.listMailboxesWithDisk(ctx.providerId, ctx.accountRef),
          this.providerRuntime.listForwarders(ctx.providerId, ctx.accountRef).catch(() => []),
        ]);
        email = { mailboxes, forwarders };
      } catch (error) {
        emailError = normalizeProviderError(error).message;
      }
    }

    let databases: unknown[] = [];
    let databasesError: string | null = null;
    if (capabilities.uapi) {
      try {
        databases = await this.providerRuntime.listDatabases(ctx.providerId, ctx.accountRef);
      } catch (error) {
        databasesError = normalizeProviderError(error).message;
      }
    }

    let ftp: unknown[] = [];
    let ftpError: string | null = null;
    if (capabilities.uapi) {
      try {
        ftp = await this.providerRuntime.listFtpAccounts(ctx.providerId, ctx.accountRef);
      } catch (error) {
        ftpError = normalizeProviderError(error).message;
      }
    }

    return {
      hostingId: ctx.service.id,
      subscriptionId: ctx.subscription.uuid,
      internalServiceId: ctx.internalServiceId,
      provider: {
        id: ctx.providerId,
        kind: ctx.providerKind,
        lastSync: providerRow?.lastSync ?? null,
      },
      capabilities,
      usage: { current: usage, history: usageHistory, error: usageError },
      ssl: { info: ssl, error: sslError },
      backups: {
        enabled: backupsEnabled,
        items: backups,
        restoreAvailable: capabilities.backupRestore,
        downloadAvailable: capabilities.backupDownload,
        error: backupError,
      },
      domains: { items: domains, error: domainsError },
      email: {
        mailboxes: email && typeof email === 'object' && !Array.isArray(email)
          ? (email as { mailboxes?: unknown[] }).mailboxes ?? []
          : [],
        forwarders: email && typeof email === 'object' && !Array.isArray(email)
          ? (email as { forwarders?: unknown[] }).forwarders ?? []
          : [],
        error: emailError,
      },
      databases: { items: databases, error: databasesError },
      ftp: { items: ftp, error: ftpError },
      history,
    };
  }

  async consumeSsoTicket(session: SessionPayload, ticketToken: string): Promise<string> {
    if (!ticketToken || ticketToken.length < 20) {
      throw providerError('NOT_FOUND', 'SSO link is invalid or expired.');
    }
    const tokenHash = crypto.createHash('sha256').update(ticketToken).digest('hex');
    const numericUserId = await this.resolveNumericUser(session);
    const ticket = await this.prisma.orm.ProviderSsoTicket.where({ tokenHash }).first();
    if (!ticket || ticket.usedAt) {
      throw providerError('NOT_FOUND', 'SSO link is invalid or already used.');
    }
    if (ticket.userId !== numericUserId) {
      throw providerError('PERMISSION_DENIED', 'SSO link does not belong to this account.');
    }
    if (Number(ticket.expiresAt.epochMilliseconds) <= Date.now()) {
      throw providerError('NOT_FOUND', 'SSO link has expired.');
    }
    const target = ticket.target as SsoTarget;
    const hostingService = await this.prisma.orm.HostingService.where({
      id: ticket.hostingServiceId,
    }).first();
    let providerKind = 'plus_datacenter';
    try {
      const provider = await this.providerRuntime.getProviderRow(ticket.providerId);
      providerKind = provider?.providerKind ?? providerKind;
    } catch {
      // keep default provider kind for operation logging
    }
    const result = await this.providerOperations.run(
      {
        providerId: ticket.providerId,
        providerKind,
        operation: 'whm.create_user_session',
        internalServiceId:
          hostingService?.internalServiceId ?? ticket.hostingServiceId,
        providerAccountRef: ticket.accountRef,
        requestSummary: { username: ticket.accountRef, target },
        actorType: 'customer',
        actorId: session.userId,
      },
      () =>
        this.providerRuntime.createSessionUrl(
          ticket.providerId,
          ticket.accountRef,
          target,
        ),
    );
    // Mark the ticket consumed only after the provider session URL has been
    // issued successfully. If the provider call fails the ticket remains
    // unconsumed so the customer can retry within the 90-second window.
    await this.prisma.orm.ProviderSsoTicket.where({ id: ticket.id }).update({
      usedAt: Temporal.Now.instant(),
    });
    return result.value;
  }

  private async getHostingProviderId(): Promise<number> {
    const providers = await this.prisma.orm.HostingProvider.where({
      connectionStatus: 'Online',
    }).all();
    const hostingProviders = providers.filter(p => p.type === 'Web Hosting Panel' || p.type === 'Shared Web');
    return hostingProviders[0]?.id ?? 1;
  }

  private async getVpsProviderId(): Promise<number> {
    const providers = await this.prisma.orm.HostingProvider.where({
      connectionStatus: 'Online',
    }).all();
    const vpsProviders = providers.filter(p => p.type === 'KVM / Cloud' || p.type === 'VPS');
    return vpsProviders[0]?.id ?? 1;
  }

  private async getDnsProviderId(): Promise<number> {
    const providers = await this.prisma.orm.HostingProvider.where({
      connectionStatus: 'Online',
    }).all();
    const dnsProviders = providers.filter(p => p.type === 'Domain Registrar' || p.type === 'DNS');
    return dnsProviders[0]?.id ?? 1;
  }

  async getSnapshot(session: SessionPayload) {
    const snap = await this.portalRepository.getSnapshot(
      session.userId,
      session.email,
      session.sessionId,
    );
    const configured = this.vpsHypervisor.isConfigured;
    const caps = this.vpsHypervisor.capabilities;
    return {
      ...snap,
      vpsProviderIntegrated: configured && snap.vpsProviderIntegrated !== false,
      vpsCapabilities: {
        power: configured && caps.power,
        console: configured && caps.console,
        sshKeys: configured && caps.sshKeys,
        osReinstall: configured && caps.osReinstall,
        monitoring: configured && caps.monitoring,
        backups: configured && caps.backups,
      },
    };
  }

  getKnowledgeBase() {
    const articles = [
      {
        id: 'kb-getting-started',
        category: 'Getting Started',
        title: 'How to launch your first website on Virtanis Hosting',
        summary:
          'Step-by-step guide covering domain pointing, uploading files, and issuing SSL certificates.',
        readTime: '4 min read',
        steps: [
          'Verify your domain nameservers point to ns1.virtanis.net and ns2.virtanis.net.',
          'Open Web Hosting -> Manage -> Access Information to sign in to your control panel.',
          'Upload your project files to public_html or deploy via Git/FTP.',
          'Open SSL Certificates and enable free Let’s Encrypt AutoSSL for your domain.',
        ],
        relatedIds: ['kb-dns-records', 'kb-ssl-auto'],
      },
      {
        id: 'kb-dz-rules',
        category: 'Domains',
        title: 'NIC.DZ (.dz) domain registration and transfer rules',
        summary:
          'Required documentation, NIF/RC rules, and manual processing timelines for .dz domains.',
        readTime: '5 min read',
        steps: [
          'Prepare your Algerian Commercial Register (RC), NIF, or trademark certificate.',
          '.dz domains are managed by NIC.DZ and do not use standard EPP transfer codes.',
          'To update registrant contacts or transfer a .dz domain, open a Domains ticket with your company NIF/RC or signed authorization.',
        ],
        relatedIds: ['kb-dns-records'],
      },
      {
        id: 'kb-dns-records',
        category: 'DNS Management',
        title: 'Understanding A, CNAME, MX, and TXT records',
        summary:
          'Configure web routing, email delivery, SPF/DKIM authentication, and domain verification.',
        readTime: '6 min read',
        steps: [
          'Use an A record to map your root domain (@) or subdomain to an IPv4 address.',
          'Use a CNAME record to alias a subdomain such as www to your root domain.',
          'Protect your MX and TXT (SPF/DKIM) records so email delivery stays uninterrupted.',
        ],
        relatedIds: ['kb-email-imap'],
      },
      {
        id: 'kb-email-imap',
        category: 'Email Services',
        title: 'Configuring professional email in Outlook, Thunderbird, or mobile',
        summary:
          'Recommended IMAP (993) and SMTP (465) settings with SSL/TLS encryption.',
        readTime: '3 min read',
        steps: [
          'Create your mailbox in Email Services with a strong password.',
          'Configure Incoming IMAP server: mail.virtanis.net, Port 993 (SSL/TLS).',
          'Configure Outgoing SMTP server: mail.virtanis.net, Port 465 (SSL/TLS) with authentication.',
        ],
        relatedIds: ['kb-dns-records'],
      },
      {
        id: 'kb-vps-ssh',
        category: 'VPS Management',
        title: 'Hardening your KVM VPS with SSH and firewall rules',
        summary:
          'Essential post-provisioning steps for Ubuntu and Debian VPS instances.',
        readTime: '5 min read',
        steps: [
          'Connect using ssh root@<your-vps-ip> or your configured SSH port.',
          'Create a non-root sudo user and enable key-based SSH authentication.',
          'Enable UFW or nftables allowing only required service ports (22, 80, 443).',
        ],
        relatedIds: ['kb-ssl-auto'],
      },
      {
        id: 'kb-ssl-auto',
        category: 'Security',
        title: 'Enabling AutoSSL and enforcing HTTPS redirects',
        summary:
          'Keep your sites encrypted with automated 90-day Let’s Encrypt renewals.',
        readTime: '3 min read',
        steps: [
          'Ensure your domain DNS A record resolves to your hosting server IP.',
          'Open SSL Certificates and click Issue SSL or Run AutoSSL for the domain.',
          'AutoSSL renews certificates automatically before expiration.',
        ],
        relatedIds: ['kb-getting-started'],
      },
      {
        id: 'kb-billing-dzd',
        category: 'Billing & Payments',
        title: 'Paying invoices in DZD via CIB, Edahabia, BaridiMob, and Bank Transfer',
        summary:
          'How DZD invoice settlement, TVA, and proof-of-payment verification work.',
        readTime: '4 min read',
        steps: [
          'Open Invoices and select any unpaid invoice to pay online via CIB or Edahabia.',
          'For BaridiMob or corporate Bank Transfer, upload your transfer receipt under Billing -> Payment Methods.',
          'Receipts are reviewed by billing staff before marking the invoice Paid.',
        ],
        relatedIds: ['kb-getting-started'],
      },
    ];
    const categories = [
      'All',
      'Getting Started',
      'Domains',
      'DNS Management',
      'Email Services',
      'VPS Management',
      'Security',
      'Billing & Payments',
    ];
    return { articles, categories };
  }

  async executeAction(session: SessionPayload, body: ActionPayload) {
    try {
      let message = 'Action completed';
      let twoFactorSetup: { secret: string; otpauthUrl: string } | undefined;

      if (body.action === 'vps.console') {
        const snap = await this.getSnapshot(session);
        const server = snap.vps.find(
          (v) => v.id === body.vpsId && v.userId === session.userId,
        );
        if (!server) throw new Error('VPS not found');
        if (!this.vpsHypervisor.isConfigured || !this.vpsHypervisor.capabilities.console) {
          throw providerError(
            'UNSUPPORTED',
            'VPS console access is not supported by the current provider.',
          );
        }
        const vpsProviderId = await this.getVpsProviderId();
        const consoleUrl = await this.vpsHypervisor.generateConsoleUrl(
          vpsProviderId,
          server.id,
          server.publicIp,
        );
        return {
          ok: true,
          message: `Console session ready for ${server.name}`,
          data: { consoleUrl },
          snapshot: snap,
        };
      }

      if (body.action === 'vps.sync') {
        const snap = await this.getSnapshot(session);
        const server = snap.vps.find(
          (v) => v.id === body.vpsId && v.userId === session.userId,
        );
        if (!server) throw new Error('VPS not found');
        if (!this.vpsHypervisor.isConfigured || !this.vpsHypervisor.capabilities.ipSync) {
          throw providerError(
            'UNSUPPORTED',
            'VPS resource sync is not supported by the current provider.',
          );
        }
        const vpsProviderId = await this.getVpsProviderId();
        const synced = await this.vpsHypervisor.syncInstance(vpsProviderId, server.id);
        const mon = this.vpsHypervisor.capabilities.monitoring
          ? await this.vpsHypervisor.getMonitoring(vpsProviderId, server.id)
          : null;
        await this.prisma.orm.VpsServer.where({ uuid: server.id }).update({
          publicIp: synced.publicIp || server.publicIp,
          location: synced.location || server.location,
          powerState: synced.powerState,
          status: synced.status,
          vcpu: synced.vcpu,
          ramGb: synced.ramGb,
          diskGb: synced.diskGb,
          ...(mon?.cpuPercent !== null && mon?.cpuPercent !== undefined
            ? { cpuPercent: mon.cpuPercent }
            : {}),
          ...(mon?.ramPercent !== null && mon?.ramPercent !== undefined
            ? { ramPercent: mon.ramPercent }
            : {}),
          updatedAt: new Date(),
        });
        const updatedSnap = await this.getSnapshot(session);
        return {
          ok: true,
          message: `Synced live resources for ${server.name}`,
          data: { synced, monitoring: mon },
          snapshot: updatedSnap,
        };
      }

      if (
        body.action === 'notification.markRead' ||
        body.action === 'notification.markUnread' ||
        body.action === 'notification.markAllRead'
      ) {
        const numericUserId = await this.resolveNumericUser(session);
        if (this.notifications) {
          if (body.action === 'notification.markAllRead') {
            await this.notifications.markAllRead(numericUserId);
            message = 'All notifications marked as read';
          } else {
            const notifId = Number(body.notificationId);
            if (!Number.isInteger(notifId) || notifId <= 0) {
              throw new Error('Invalid notificationId');
            }
            const read = body.action === 'notification.markRead';
            await this.notifications.markRead(numericUserId, notifId, read);
            message = read
              ? 'Notification marked as read'
              : 'Notification marked as unread';
          }
        }
        const snapshot = await this.portalRepository.getSnapshot(
          session.userId,
          session.email,
          session.sessionId,
        );
        return { ok: true, message, snapshot };
      }

      if (body.action === 'settings.setup2fa') {
        await this.portalRepository.getSnapshot(
          session.userId,
          session.email,
          session.sessionId,
        );
        twoFactorSetup = await this.portalRepository.setupTwoFactor(
          session.userId,
          session.email,
        );
        const snapshot = await this.portalRepository.getSnapshot(
          session.userId,
          session.email,
          session.sessionId,
        );
        return {
          ok: true,
          message: 'Scan or enter the secret key in your authenticator app.',
          twoFactorSetup,
          snapshot,
        };
      }

      const phase4Actions = new Set([
        'hosting.usage',
        'hosting.sslStatus',
        'hosting.sslEnable',
        'hosting.sslInstall',
        'hosting.sslVerify',
        'hosting.backupsList',
        'hosting.backupRestore',
        'hosting.backupDownload',
        'hosting.restoreStatus',
        'hosting.restoreHistory',
        'hosting.sso',
        'hosting.history',
        'hosting.domainList',
        'hosting.domainAdd',
        'hosting.domainRemove',
        'hosting.domainDocumentRoot',
        'hosting.emailPassword',
        'hosting.emailQuota',
        'hosting.databaseInfo',
        'hosting.databaseUserCreate',
        'hosting.databaseUserDelete',
        'hosting.ftpHomedir',
        'hosting.ftpQuota',
      ]);
      if (phase4Actions.has(body.action)) {
        const outcome = await this.executePhase4Action(session, body);
        const snapshot = await this.portalRepository.getSnapshot(
          session.userId,
          session.email,
          session.sessionId,
        );
        return {
          ok: true,
          message: outcome.message,
          data: outcome.data ?? null,
          snapshot,
        };
      }

      const snapshot = await this.portalRepository.mutateSnapshot(
        session.userId,
        session.email,
        async (snap) => {
          switch (body.action) {
            case 'domain.toggleAutoRenew': {
              const dom = snap.domains.find(
                (d) => d.id === body.domainId && d.userId === session.userId,
              );
              if (!dom) throw new Error('Domain not found');
              dom.autoRenew = !dom.autoRenew;
              message = `Auto-renewal ${dom.autoRenew ? 'enabled' : 'disabled'} for ${dom.name}`;
              snap.activities = addActivity(
                snap,
                'domain',
                'Domain auto-renewal updated',
                message,
              );
              return snap;
            }

            case 'domain.toggleLock': {
              const dom = snap.domains.find(
                (d) => d.id === body.domainId && d.userId === session.userId,
              );
              if (!dom) throw new Error('Domain not found');
              dom.transferLock = !dom.transferLock;
              message = `Transfer lock ${dom.transferLock ? 'enabled' : 'disabled'} for ${dom.name}`;
              snap.activities = addActivity(
                snap,
                'security',
                'Domain transfer lock updated',
                message,
              );
              return snap;
            }

            case 'domain.renew': {
              const dom = snap.domains.find(
                (d) => d.id === body.domainId && d.userId === session.userId,
              );
              if (!dom) throw new Error('Domain not found');
              const exp = new Date(dom.expiresAt);
              exp.setFullYear(exp.getFullYear() + 1);
              dom.expiresAt = exp.toISOString().slice(0, 10);
              dom.status = 'Active';
              message = `Renewed ${dom.name} for 1 year (${dom.renewalPriceDzd.toLocaleString('en-US')} DA)`;
              snap.activities = addActivity(
                snap,
                'domain',
                'Domain renewed',
                message,
              );
              return snap;
            }

            case 'domain.updateNameservers': {
              const dom = snap.domains.find(
                (d) => d.id === body.domainId && d.userId === session.userId,
              );
              if (!dom) throw new Error('Domain not found');
              const cleaned = body.nameservers
                .map((n) => n.trim().toLowerCase())
                .filter(Boolean);
              if (cleaned.length < 2)
                throw new Error('At least 2 nameservers are required');
              dom.usingVirtanisNs = body.usingVirtanisNs;
              dom.nameservers = body.usingVirtanisNs
                ? ['ns1.virtanis.net', 'ns2.virtanis.net']
                : cleaned;
              message = `Nameservers updated for ${dom.name}`;
              snap.activities = addActivity(
                snap,
                'dns',
                'Nameservers updated',
                `${dom.name} -> ${dom.nameservers.join(', ')}`,
              );
              return snap;
            }

            case 'domain.updateContacts': {
              const dom = snap.domains.find(
                (d) => d.id === body.domainId && d.userId === session.userId,
              );
              if (!dom) throw new Error('Domain not found');
              dom.contacts = body.contacts;
              message = `WHOIS contact details saved for ${dom.name}`;
              snap.activities = addActivity(
                snap,
                'domain',
                'Domain contacts updated',
                dom.name,
              );
              return snap;
            }

            case 'domain.transferIn': {
              const domainName = body.domain.trim().toLowerCase();
              const authCode = body.authCode.trim();
              const registrantName = body.registrantName.trim();
              const registrantEmail = body.registrantEmail.trim();
              if (!domainName || !domainName.includes('.')) {
                throw new Error('Please enter a valid domain name (e.g. example.com)');
              }
              if (!authCode) {
                throw new Error('EPP / Authorization code is required for transfer-in');
              }
              if (!registrantName || !registrantEmail) {
                throw new Error('Registrant name and email are required');
              }
              const tld = domainName.slice(domainName.lastIndexOf('.'));
              if (tld === '.dz') {
                throw new Error(
                  'Automated EPP transfer-in is not supported for .dz domains. Please open a Domains support ticket with your NIC.DZ authorization.',
                );
              }
              const existing = snap.domains.find(
                (d) => d.name.toLowerCase() === domainName,
              );
              if (existing) {
                throw new Error(`Domain ${domainName} is already in your account`);
              }
              const now = new Date();
              const exp = new Date(now);
              exp.setFullYear(exp.getFullYear() + 1);
              snap.domains.unshift({
                id: `dom_${crypto.randomBytes(6).toString('hex')}`,
                userId: session.userId,
                name: domainName,
                tld,
                registrar: 'Virtanis Registrar',
                registeredAt: now.toISOString().slice(0, 10),
                expiresAt: exp.toISOString().slice(0, 10),
                autoRenew: true,
                transferLock: false,
                status: 'Pending',
                renewalPriceDzd: 2500,
                nameservers: ['ns1.virtanis.net', 'ns2.virtanis.net'],
                usingVirtanisNs: true,
                contacts: {
                  registrantName,
                  registrantEmail,
                  registrantPhone: snap.user.phone ?? '',
                  organization: snap.user.companyName ?? '',
                  adminEmail: registrantEmail,
                  techEmail: registrantEmail,
                },
              });
              message = `Transfer-in request submitted for ${domainName}`;
              snap.activities = addActivity(
                snap,
                'domain',
                'Domain transfer-in requested',
                message,
              );
              return snap;
            }

            case 'domain.transferOut': {
              const dom = snap.domains.find(
                (d) => d.id === body.domainId && d.userId === session.userId,
              );
              if (!dom) throw new Error('Domain not found');
              if (dom.tld === '.dz') {
                throw new Error(
                  'Automated transfer-out is not supported for .dz domains. Please open a Domains support ticket for NIC.DZ authorization.',
                );
              }
              if (dom.status !== 'Active') {
                throw new Error(
                  `Cannot request transfer-out for a domain with status ${dom.status}`,
                );
              }
              if (dom.transferLock) {
                throw new Error(
                  'Disable the Registrar Transfer Lock before requesting a transfer-out',
                );
              }
              const authCode = `EPP-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
              dom.status = 'Pending';
              const reasonNote = body.reason?.trim()
                ? ` (${body.reason.trim()})`
                : '';
              message = `Transfer-out requested for ${dom.name}. Auth code: ${authCode}`;
              snap.activities = addActivity(
                snap,
                'domain',
                'Domain transfer-out requested',
                `${dom.name}${reasonNote}`,
              );
              return snap;
            }

            case 'dns.add': {
              const dom = snap.domains.find(
                (d) => d.id === body.domainId && d.userId === session.userId,
              );
              if (!dom) throw new Error('Domain not found');
              const err = validateDnsRecordInput(body);
              if (err) throw new Error(err);
              const dnsProviderId = await this.getDnsProviderId();
              await this.dnsProvider.upsertRecord(dnsProviderId, {
                domainName: dom.name,
                type: body.type,
                name: body.name.trim(),
                value: body.value.trim(),
                ttl: Number(body.ttl),
                priority: body.priority,
              });
              snap.dnsRecords.unshift({
                id: `dns_${crypto.randomBytes(4).toString('hex')}`,
                userId: session.userId,
                domainId: dom.id,
                domainName: dom.name,
                type: body.type,
                name: body.name.trim(),
                value: body.value.trim(),
                ttl: Number(body.ttl),
                priority: body.priority,
              });
              message = `Added ${body.type} record (${body.name}) for ${dom.name}`;
              snap.activities = addActivity(
                snap,
                'dns',
                'DNS record added',
                message,
              );
              // Record DNS history for audit
              try {
                const prismaDomain = await this.prisma.orm.Domain.where({
                  uuid: dom.id,
                }).first();
                if (prismaDomain) {
                  await this.prisma.orm.DnsRecordHistory.create({
                    domainId: prismaDomain.id,
                    recordId: null,
                    userId: Number(session.userId),
                    action: 'create',
                    type: body.type,
                    name: body.name.trim(),
                    oldValue: null,
                    newValue: body.value.trim(),
                    oldTtl: null,
                    newTtl: Number(body.ttl),
                    oldPriority: null,
                    newPriority: body.priority ?? null,
                    changedBy: session.email ?? session.userId,
                  } as any);
                }
              } catch {
                // History write must never mask the DNS result.
              }
              return snap;
            }

            case 'dns.update': {
              const rec = snap.dnsRecords.find(
                (r) => r.id === body.recordId && r.userId === session.userId,
              );
              if (!rec) throw new Error('DNS record not found');
              const err = validateDnsRecordInput(body);
              if (err) throw new Error(err);
              const oldValue = rec.value;
              const oldTtl = rec.ttl;
              const oldPriority = rec.priority ?? null;
              const dnsProviderId = await this.getDnsProviderId();
              await this.dnsProvider.upsertRecord(dnsProviderId, {
                domainName: rec.domainName,
                type: body.type,
                name: body.name.trim(),
                value: body.value.trim(),
                ttl: Number(body.ttl),
                priority: body.priority,
              });
              rec.type = body.type;
              rec.name = body.name.trim();
              rec.value = body.value.trim();
              rec.ttl = Number(body.ttl);
              rec.priority = body.priority;
              message = `Updated ${rec.type} record (${rec.name}) on ${rec.domainName}`;
              snap.activities = addActivity(
                snap,
                'dns',
                'DNS record updated',
                message,
              );
              // Record DNS history for audit
              try {
                const dotIndex = rec.domainName.lastIndexOf('.');
                const domainName =
                  dotIndex > 0 ? rec.domainName.slice(0, dotIndex) : rec.domainName;
                const tld = dotIndex > 0 ? rec.domainName.slice(dotIndex) : '';
                const prismaDomain = await this.prisma.orm.Domain.where({
                  name: domainName,
                  tld,
                }).first();
                if (prismaDomain) {
                  await this.prisma.orm.DnsRecordHistory.create({
                    domainId: prismaDomain.id,
                    recordId: Number(rec.id.replace('dns_', '')) || null,
                    userId: Number(session.userId),
                    action: 'update',
                    type: rec.type,
                    name: rec.name,
                    oldValue,
                    newValue: body.value.trim(),
                    oldTtl,
                    newTtl: Number(body.ttl),
                    oldPriority,
                    newPriority: body.priority ?? null,
                    changedBy: session.email ?? session.userId,
                  } as any);
                }
              } catch {
                // History write must never mask the DNS result.
              }
              return snap;
            }

            case 'dns.delete': {
              const rec = snap.dnsRecords.find(
                (r) => r.id === body.recordId && r.userId === session.userId,
              );
              if (!rec) throw new Error('DNS record not found');
              if (rec.protected) {
                throw new Error(
                  `Protected ${rec.type} record (${rec.name}) cannot be deleted.`,
                );
              }
              const dnsProviderId = await this.getDnsProviderId();
              await this.dnsProvider.deleteRecord(dnsProviderId, {
                domainName: rec.domainName,
                type: rec.type,
                name: rec.name,
                value: rec.value,
                ttl: rec.ttl,
              });
              snap.dnsRecords = snap.dnsRecords.filter(
                (r) => r.id !== body.recordId,
              );
              message = `Deleted ${rec.type} record (${rec.name}) from ${rec.domainName}`;
              snap.activities = addActivity(
                snap,
                'dns',
                'DNS record deleted',
                message,
              );
              // Record DNS history for audit
              try {
                const dotIndex = rec.domainName.lastIndexOf('.');
                const domainName = dotIndex > 0 ? rec.domainName.slice(0, dotIndex) : rec.domainName;
                const tld = dotIndex > 0 ? rec.domainName.slice(dotIndex) : '';
                const prismaDomain = await this.prisma.orm.Domain.where({
                  name: domainName,
                  tld,
                }).first();
                if (prismaDomain) {
                  await this.prisma.orm.DnsRecordHistory.create({
                    domainId: prismaDomain.id,
                    recordId: Number(rec.id.replace('dns_', '')) || null,
                    userId: Number(session.userId),
                    action: 'delete',
                    type: rec.type,
                    name: rec.name,
                    oldValue: rec.value,
                    newValue: null,
                    oldTtl: rec.ttl,
                    newTtl: null,
                    oldPriority: rec.priority ?? null,
                    newPriority: null,
                    changedBy: session.email ?? session.userId,
                  } as any);
                }
              } catch {
                // History write must never mask the DNS result.
              }
              return snap;
            }

            case 'hosting.addWebsite': {
              const h = snap.hosting.find(
                (s) => s.id === body.hostingId && s.userId === session.userId,
              );
              if (!h) throw new Error('Hosting service not found');
              const clean = body.domain.trim().toLowerCase();
              if (!clean || !clean.includes('.'))
                throw new Error('Enter a valid domain or subdomain');
              h.websites.push({
                id: `web_${crypto.randomBytes(4).toString('hex')}`,
                domain: clean,
                kind: body.kind,
                documentRoot: `/domains/${clean}`,
                phpVersion: 'PHP 8.3',
                status: 'Active',
              });
              message = `${body.kind} website ${clean} added`;
              snap.activities = addActivity(
                snap,
                'hosting',
                'Website added',
                message,
              );
              return snap;
            }

            case 'hosting.createMailbox': {
              const h = snap.hosting.find(
                (s) => s.id === body.hostingId && s.userId === session.userId,
              );
              if (!h) throw new Error('Hosting service not found');
              const local = body.localPart
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9._-]/g, '');
              if (!local) throw new Error('Invalid mailbox name');
              const address = `${local}@${h.primaryDomain}`;
              if (snap.mailboxes.some((m) => m.address === address)) {
                throw new Error('Mailbox already exists');
              }
              const hostingProviderId = await this.getHostingProviderId();
              await this.hostingPanel.syncMailbox(hostingProviderId, {
                action: 'create',
                username: h.username,
                domain: h.primaryDomain,
                localPart: local,
                quotaMb: Number(body.quotaMb) || 1024,
              });
              snap.mailboxes.unshift({
                id: `mb_${crypto.randomBytes(4).toString('hex')}`,
                userId: session.userId,
                hostingId: h.id,
                address,
                domain: h.primaryDomain,
                quotaMb: Number(body.quotaMb) || 1024,
                usedMb: 0,
                status: 'Active',
                createdAt: new Date().toISOString().slice(0, 10),
              });
              h.mailboxesUsed += 1;
              message = `Mailbox ${address} created`;
              snap.activities = addActivity(
                snap,
                'hosting',
                'Mailbox created',
                address,
              );
              return snap;
            }

            case 'hosting.deleteMailbox': {
              const mb = snap.mailboxes.find(
                (m) => m.id === body.mailboxId && m.userId === session.userId,
              );
              if (!mb) throw new Error('Mailbox not found');
              snap.mailboxes = snap.mailboxes.filter((m) => m.id !== mb.id);
              const h = snap.hosting.find((s) => s.id === mb.hostingId);
              if (h && h.mailboxesUsed > 0) h.mailboxesUsed -= 1;
              message = `Mailbox ${mb.address} deleted`;
              snap.activities = addActivity(
                snap,
                'hosting',
                'Mailbox deleted',
                mb.address,
              );
              return snap;
            }

            case 'hosting.resetMailboxPassword': {
              const mb = snap.mailboxes.find(
                (m) => m.id === body.mailboxId && m.userId === session.userId,
              );
              if (!mb) throw new Error('Mailbox not found');
              message = `Password reset link sent for ${mb.address}`;
              snap.activities = addActivity(
                snap,
                'security',
                'Mailbox password reset',
                mb.address,
              );
              return snap;
            }

            case 'hosting.createDatabase': {
              const h = snap.hosting.find(
                (s) => s.id === body.hostingId && s.userId === session.userId,
              );
              if (!h) throw new Error('Hosting service not found');
              const clean = body.name
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9_]/g, '');
              if (!clean) throw new Error('Invalid database name');
              const dbName = `${h.username}_${clean}`;
              const dbUser = `${h.username}_u${Math.floor(10 + Math.random() * 89)}`;
              const hostingProviderId = await this.getHostingProviderId();
              await this.hostingPanel.syncDatabase(hostingProviderId, {
                action: 'create',
                username: h.username,
                dbName,
                dbUser,
              });
              snap.databases.unshift({
                id: `db_${crypto.randomBytes(4).toString('hex')}`,
                userId: session.userId,
                hostingId: h.id,
                name: dbName,
                type: body.type,
                username: dbUser,
                createdAt: new Date().toISOString().slice(0, 10),
              });
              h.databasesUsed += 1;
              message = `Database ${dbName} (${body.type}) created`;
              snap.activities = addActivity(
                snap,
                'hosting',
                'Database created',
                message,
              );
              return snap;
            }

            case 'hosting.deleteDatabase': {
              const dbRec = snap.databases.find(
                (d) => d.id === body.databaseId && d.userId === session.userId,
              );
              if (!dbRec) throw new Error('Database not found');
              snap.databases = snap.databases.filter((d) => d.id !== dbRec.id);
              const h = snap.hosting.find((s) => s.id === dbRec.hostingId);
              if (h && h.databasesUsed > 0) h.databasesUsed -= 1;
              message = `Database ${dbRec.name} deleted`;
              snap.activities = addActivity(
                snap,
                'hosting',
                'Database deleted',
                dbRec.name,
              );
              return snap;
            }

            case 'hosting.resetFtpPassword': {
              const h = snap.hosting.find(
                (s) => s.id === body.hostingId && s.userId === session.userId,
              );
              if (!h) throw new Error('Hosting service not found');
              message = `FTP/Panel password reset instructions sent to ${snap.user.email}`;
              snap.activities = addActivity(
                snap,
                'security',
                'Hosting password reset',
                h.primaryDomain,
              );
              return snap;
            }

            case 'hosting.requestUpgrade': {
              const h = snap.hosting.find(
                (s) => s.id === body.hostingId && s.userId === session.userId,
              );
              if (!h) throw new Error('Hosting service not found');
              const targetPlan = body.targetPlanId.trim();
              if (!targetPlan) throw new Error('Target plan is required');
              const ticket = makePortalTicket({
                userId: session.userId,
                authorName: snap.user.fullName,
                subject: `Plan upgrade request for ${h.primaryDomain} -> ${targetPlan}`,
                department: 'Billing',
                priority: 'Normal',
                relatedService: `${h.planName} (${h.primaryDomain})`,
                message: body.notes?.trim()
                  ? `Upgrade requested to ${targetPlan}.\n\nNotes: ${body.notes.trim()}`
                  : `Customer requested an upgrade from ${h.planName} to ${targetPlan}.`,
              });
              snap.tickets.unshift(ticket);
              message = `Upgrade request submitted for ${h.primaryDomain} (Ticket #${ticket.ticketNumber})`;
              snap.activities = addActivity(
                snap,
                'hosting',
                'Hosting upgrade requested',
                message,
              );
              return snap;
            }

            case 'hosting.requestCancellation': {
              const h = snap.hosting.find(
                (s) => s.id === body.hostingId && s.userId === session.userId,
              );
              if (!h) throw new Error('Hosting service not found');
              const reason = body.reason.trim();
              if (!reason) throw new Error('Cancellation reason is required');
              const ticket = makePortalTicket({
                userId: session.userId,
                authorName: snap.user.fullName,
                subject: `Cancellation request for ${h.primaryDomain}`,
                department: 'Billing',
                priority: 'Normal',
                relatedService: `${h.planName} (${h.primaryDomain})`,
                message: `Customer requested service cancellation.\n\nReason: ${reason}`,
              });
              snap.tickets.unshift(ticket);
              message = `Cancellation request submitted for ${h.primaryDomain} (Ticket #${ticket.ticketNumber})`;
              snap.activities = addActivity(
                snap,
                'hosting',
                'Hosting cancellation requested',
                message,
              );
              return snap;
            }

            case 'ssl.enable': {
              const cleanDomain = body.domain.trim().toLowerCase();
              if (!cleanDomain) throw new Error('Domain is required');
              const matchedHosting = snap.hosting.find(
                (h) =>
                  h.id === body.hostingId && h.userId === session.userId,
              );
              if (body.hostingId && !matchedHosting) {
                throw new Error('Hosting service not found');
              }
              const ownedHosting = matchedHosting ?? snap.hosting.find(
                (h) =>
                  h.userId === session.userId &&
                  (h.primaryDomain.toLowerCase() === cleanDomain ||
                    h.websites?.some(
                      (w) => w.domain.toLowerCase() === cleanDomain,
                    )),
              );
              const ownsDomain = snap.domains.some(
                (d) =>
                  d.userId === session.userId &&
                  d.name.toLowerCase() === cleanDomain,
              );
              if (!ownedHosting && !ownsDomain) {
                throw new Error('Domain is not attached to your account');
              }
              const hostingProviderId = await this.getHostingProviderId();
              await this.hostingPanel.issueSsl(
                hostingProviderId,
                ownedHosting?.username ?? 'virtanis',
                cleanDomain,
              );
              const now = new Date();
              const exp = new Date(now);
              exp.setDate(exp.getDate() + 90);
              snap.sslCertificates.unshift({
                id: `ssl_${crypto.randomBytes(4).toString('hex')}`,
                userId: session.userId,
                hostingId: body.hostingId,
                domain: cleanDomain,
                issuer: "Let's Encrypt R10",
                type: 'DV Single Domain',
                issuedAt: now.toISOString().slice(0, 10),
                expiresAt: exp.toISOString().slice(0, 10),
                status: 'Active',
                autoRenew: true,
              });
              message = `SSL certificate issued for ${cleanDomain}`;
              snap.activities = addActivity(
                snap,
                'security',
                'SSL certificate enabled',
                cleanDomain,
              );
              return snap;
            }

            case 'ssl.renew': {
              const cert = snap.sslCertificates.find(
                (c) => c.id === body.sslId && c.userId === session.userId,
              );
              if (!cert) throw new Error('Certificate not found');
              const now = new Date();
              const exp = new Date(now);
              exp.setDate(exp.getDate() + 90);
              cert.issuedAt = now.toISOString().slice(0, 10);
              cert.expiresAt = exp.toISOString().slice(0, 10);
              cert.status = 'Active';
              message = `SSL certificate renewed for ${cert.domain}`;
              snap.activities = addActivity(
                snap,
                'security',
                'SSL certificate renewed',
                cert.domain,
              );
              return snap;
            }

            case 'backup.restore': {
              const bkp = snap.backups.find(
                (b) => b.id === body.backupId && b.userId === session.userId,
              );
              if (!bkp) throw new Error('Backup not found');
              bkp.status = 'Restoring';
              message = `Restore job queued for ${bkp.targetName} (${bkp.backupType})`;
              snap.activities = addActivity(
                snap,
                'hosting',
                'Backup restore started',
                message,
              );
              return snap;
            }

            case 'vps.power': {
              const server = snap.vps.find(
                (v) => v.id === body.vpsId && v.userId === session.userId,
              );
              if (!server) throw new Error('VPS not found');
              if (!this.vpsHypervisor.isConfigured || !this.vpsHypervisor.capabilities.power) {
                throw providerError(
                  'UNSUPPORTED',
                  'VPS provider is not integrated for operational controls.',
                );
              }
              const vpsProviderId = await this.getVpsProviderId();
              if (body.command === 'reinstall') {
                if (!this.vpsHypervisor.capabilities.osReinstall) {
                  throw providerError(
                    'UNSUPPORTED',
                    'OS reinstall is not supported by the current VPS provider.',
                  );
                }
                const targetOs = body.os || server.os || 'Ubuntu 24.04 LTS';
                await this.vpsHypervisor.reinstallOs(
                  vpsProviderId,
                  server.id,
                  targetOs,
                );
                server.os = targetOs;
                server.powerState = 'Running';
              } else {
                await this.vpsHypervisor.executePower(
                  vpsProviderId,
                  server.id,
                  body.command,
                );
                if (body.command === 'start') server.powerState = 'Running';
                if (body.command === 'stop') server.powerState = 'Stopped';
                if (body.command === 'restart') server.powerState = 'Running';
              }
              message = `VPS ${server.name}: ${body.command} command executed`;
              snap.activities = addActivity(
                snap,
                'hosting',
                `VPS ${body.command}`,
                server.hostname,
              );
              return snap;
            }

            case 'vps.resetRootPassword': {
              const server = snap.vps.find(
                (v) => v.id === body.vpsId && v.userId === session.userId,
              );
              if (!server) throw new Error('VPS not found');
              if (!snap.vpsProviderIntegrated || !this.vpsHypervisor.isConfigured) {
                throw providerError(
                  'UNSUPPORTED',
                  'VPS provider is not integrated for password reset.',
                );
              }
              message = `Root password reset email dispatched for ${server.name}`;
              snap.activities = addActivity(
                snap,
                'security',
                'VPS root password reset',
                server.hostname,
              );
              return snap;
            }

            case 'vps.updateRdns': {
              const server = snap.vps.find(
                (v) => v.id === body.vpsId && v.userId === session.userId,
              );
              if (!server) throw new Error('VPS not found');
              if (!body.reverseDns.trim())
                throw new Error('Reverse DNS hostname is required');
              server.reverseDns = body.reverseDns.trim().toLowerCase();
              message = `Reverse DNS updated to ${server.reverseDns}`;
              snap.activities = addActivity(
                snap,
                'dns',
                'VPS reverse DNS updated',
                message,
              );
              return snap;
            }

            case 'invoice.pay': {
              const inv = snap.invoices.find(
                (i) => i.id === body.invoiceId && i.userId === session.userId,
              );
              if (!inv) throw new Error('Invoice not found');
              if (inv.status === 'Paid')
                throw new Error('Invoice is already paid');
              inv.status = 'Paid';
              inv.paymentMethod = body.method;
              const refCode =
                body.reference?.trim() ||
                `VRT-${Date.now().toString().slice(-6)}`;
              snap.transactions.unshift({
                id: `txn_${crypto.randomBytes(4).toString('hex')}`,
                userId: session.userId,
                date: new Date().toISOString().slice(0, 10),
                invoiceNumber: inv.invoiceNumber,
                paymentMethod: body.method,
                amountDzd: inv.totalDzd,
                status: 'Succeeded',
                reference: refCode,
              });
              await sendPaymentReceiptEmail({
                to: snap.user.email,
                customerName: snap.user.fullName,
                invoiceNumber: inv.invoiceNumber,
                amountDzd: inv.totalDzd,
                paymentMethod: body.method,
                reference: refCode,
              });
              message = `Invoice ${inv.invoiceNumber} paid (${inv.totalDzd.toLocaleString('en-US')} DA)`;
              snap.activities = addActivity(
                snap,
                'invoice',
                'Invoice paid',
                message,
              );
              return snap;
            }

            case 'ticket.create': {
              if (!body.subject.trim() || !body.message.trim()) {
                throw new Error('Subject and message are required');
              }
              const tkt = makePortalTicket({
                userId: session.userId,
                authorName: snap.user.fullName,
                subject: body.subject,
                department: body.department,
                relatedService: body.relatedService,
                priority: body.priority,
                message: body.message,
                attachmentName: body.attachmentName,
              });
              snap.tickets.unshift(tkt);
              await sendTicketNotificationEmail({
                to: snap.user.email,
                ticketNumber: tkt.ticketNumber,
                subject: tkt.subject,
                authorName: snap.user.fullName,
                message: body.message,
                isStaffReply: false,
              });
              message = `Ticket ${tkt.ticketNumber} created`;
              snap.activities = addActivity(
                snap,
                'ticket',
                'Support ticket opened',
                `${tkt.ticketNumber} â€” ${tkt.subject}`,
              );
              return snap;
            }

            case 'ticket.reply': {
              const tkt = snap.tickets.find(
                (t) => t.id === body.ticketId && t.userId === session.userId,
              );
              if (!tkt) throw new Error('Ticket not found');
              if (!body.message.trim())
                throw new Error('Reply message cannot be empty');
              const now = new Date().toISOString();
              tkt.replies.push({
                id: `rep_${crypto.randomBytes(4).toString('hex')}`,
                authorName: snap.user.fullName,
                authorRole: 'customer',
                message: body.message.trim(),
                attachmentName: body.attachmentName?.trim() || undefined,
                createdAt: now,
              });
              tkt.updatedAt = now;
              if (
                tkt.status === 'Answered' ||
                tkt.status === 'Waiting for Customer'
              ) {
                tkt.status = 'Open';
              }
              message = `Reply posted to ${tkt.ticketNumber}`;
              return snap;
            }

            case 'ticket.close': {
              const tkt = snap.tickets.find(
                (t) => t.id === body.ticketId && t.userId === session.userId,
              );
              if (!tkt) throw new Error('Ticket not found');
              tkt.status = 'Closed';
              tkt.updatedAt = new Date().toISOString();
              message = `Ticket ${tkt.ticketNumber} marked as closed`;
              return snap;
            }

            case 'settings.updateProfile': {
              if (!body.fullName.trim())
                throw new Error('Full name is required');
              snap.user.fullName = body.fullName.trim();
              snap.user.phone = body.phone.trim();
              snap.user.companyName = body.companyName.trim();
              snap.user.address = body.address.trim();
              snap.user.country = body.country.trim();
              snap.user.city = body.city.trim();
              snap.user.postalCode = body.postalCode.trim();
              snap.user.nifOrTaxId = body.nifOrTaxId.trim();
              message = 'Profile settings saved';
              return snap;
            }

            case 'settings.requestEmailChange': {
              const nextEmail = body.newEmail.trim().toLowerCase();
              if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
                throw new Error('Enter a valid email address');
              }
              if (nextEmail === snap.user.email.toLowerCase()) {
                throw new Error('New email must be different from your current email');
              }
              const numUserId = await this.resolveNumericUser(session);
              const existing = await this.prisma.orm.User.where({
                email: nextEmail,
              }).first();
              if (existing && existing.id !== numUserId) {
                throw new Error('This email address is already in use');
              }
              await this.prisma.orm.User.where({ id: numUserId }).update({
                email: nextEmail,
              });
              snap.user.email = nextEmail;
              message = `Account email updated to ${nextEmail}`;
              snap.activities = addActivity(
                snap,
                'security',
                'Account email updated',
                nextEmail,
              );
              return snap;
            }

            case 'settings.changePassword': {
              await this.portalRepository.changeUserPassword(
                session.userId,
                body.currentPassword,
                body.newPassword,
                session.sessionId,
              );
              snap.sessions = snap.sessions.filter(
                (s) => s.current || (session.sessionId && s.id === session.sessionId),
              );
              snap.securityEvents.unshift({
                id: `sec_${crypto.randomBytes(4).toString('hex')}`,
                event: 'Password changed',
                ipAddress: '0.0.0.0',
                location: 'Portal',
                createdAt: new Date().toISOString(),
              });
              message = 'Password updated successfully';
              return snap;
            }

            case 'settings.toggle2fa': {
              if (body.enabled) {
                if (!body.code) {
                  throw new Error('Please enter the 6-digit code from your authenticator app.');
                }
                await this.portalRepository.enableTwoFactor(session.userId, body.code);
              } else {
                await this.portalRepository.disableTwoFactor(session.userId);
              }
              snap.user.twoFactorEnabled = body.enabled;
              snap.securityEvents.unshift({
                id: `sec_${crypto.randomBytes(4).toString('hex')}`,
                event: body.enabled ? '2FA enabled' : '2FA disabled',
                ipAddress: '0.0.0.0',
                location: 'Portal',
                createdAt: new Date().toISOString(),
              });
              message = `Two-factor authentication ${body.enabled ? 'enabled' : 'disabled'}`;
              return snap;
            }

            case 'settings.revokeSession': {
              snap.sessions = snap.sessions.filter(
                (s) => s.id !== body.sessionId || s.current || s.id === session.sessionId,
              );
              message = 'Session revoked';
              return snap;
            }

            case 'settings.updateNotifications': {
              snap.user.notifications = {
                ...snap.user.notifications,
                domainExpiration: body.notifications.domainExpiration,
                hostingRenewal: body.notifications.hostingRenewal,
                vpsRenewal: body.notifications.vpsRenewal,
                backupNotifications: body.notifications.backupNotifications,
                ticketUpdates: body.notifications.ticketUpdates,
              };
              message = 'Notification preferences saved';
              return snap;
            }

            default:
              throw new Error('Unsupported action');
          }
        },
        session.sessionId,
      );

      return { ok: true, message, snapshot };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Action failed';
      throw new HttpException(errorMessage, 400);
    }
  }
}
