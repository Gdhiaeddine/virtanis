import crypto from 'node:crypto';
import { Temporal } from 'temporal-polyfill';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { SessionPayload } from '../auth/session.js';
import { CatalogService } from '../catalog/catalog.service.js';
import {
  VPS_PLANS,
} from '../lib/hosting-plans.js';
import { sendProvisionedWelcomeEmail } from '../lib/mailer.js';
import { addActivity } from '../portal/portal.helpers.js';
import { PortalRepository } from '../portal/portal.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import { DNS_PROVIDER, HOSTING_PANEL, VPS_HYPERVISOR } from '../lib/providers/providers.module.js';
import { ProviderRuntimeService } from '../lib/providers/provider-runtime.service.js';
import { ProviderOperationService } from '../lib/providers/provider-operation.service.js';
import { verifyProviderPackageQuotas } from '../lib/providers/plus-provider.types.js';
import type { IDnsProvider } from '../lib/providers/dns-provider.interface.js';
import type { IHostingPanel, ProvisionedHostingResult } from '../lib/providers/hosting-panel.interface.js';
import type { IVpsHypervisor, ProvisionedVpsResult } from '../lib/providers/vps-hypervisor.interface.js';
import type {
  ProvisionBody,
  ProvisionOrderInput,
} from './provision.dto.js';
import { formatErrorForLog } from '../common/log-sanitizer.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ProvisionService {
  constructor(
    private readonly users: UsersRepository,
    private readonly portal: PortalRepository,
    private readonly prisma: PrismaService,
    @Inject(HOSTING_PANEL) private readonly hostingPanel: IHostingPanel,
    @Inject(VPS_HYPERVISOR) private readonly vpsHypervisor: IVpsHypervisor,
    @Inject(DNS_PROVIDER) private readonly dnsProvider: IDnsProvider,
    private readonly providerRuntime: ProviderRuntimeService,
    private readonly providerOperations: ProviderOperationService,
    private readonly catalog: CatalogService,
  ) {}

  private async getPlusHostingProvider(): Promise<any | null> {
    const providers = await this.prisma.orm.HostingProvider.where({}).all();
    const plusKinds = new Set(['plus_datacenter', 'plus-datacenter', 'plusdatacenter', 'whm']);
    const candidates = providers.filter(
      (p) => !p.maintenanceMode && plusKinds.has(String(p.providerKind ?? '').toLowerCase()),
    );
    return (
      candidates.find((p) => p.connectionStatus === 'Online') ??
      candidates[0] ??
      null
    );
  }

  private generateHostingUsername(domain: string): string {
    const base = domain
      .toLowerCase()
      .replace(/^www\./, '')
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 8);
    const start = /^[a-z]/.test(base) ? base : `v${base}`;
    return `${start}${crypto.randomBytes(1).toString('hex')}`.slice(0, 16);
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

  async run(body: ProvisionBody, session: SessionPayload | null) {
    if (!body.orderId || !body.planId) {
      throw new BadRequestException('orderId and planId are required');
    }

    const result = await this.provisionPaidOrder({
      orderId: body.orderId,
      userId: session?.userId,
      email: session?.email ?? 'demo@virtanis.com',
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

  /** Provisions a paid order into the portal (VPS or web hosting). */
  async provisionPaidOrder(input: ProvisionOrderInput): Promise<{
    status: 'active';
    serviceId: string;
    ipAddress: string;
  }> {
    const matchedUser = input.userId
      ? await this.users.findById(input.userId)
      : await this.users.findByEmail(input.email);

    const targetUserId = matchedUser?.id ?? 'usr_demo_virtanis';
    const cleanDomain = input.domainName?.trim() || 'app.virtanis.dz';
    const now = Temporal.Now.instant();
    const today = now.toString().slice(0, 10);

    if (input.category === 'vps') {
      const vpsPlan =
        VPS_PLANS.find((p) => p.id === input.planId) ?? VPS_PLANS[0];
      const vpsProviderId = await this.getVpsProviderId();
      const provisioned: ProvisionedVpsResult = await this.vpsHypervisor.provisionInstance(vpsProviderId, {
        planId: vpsPlan.id,
        hostname: cleanDomain,
      });

      const renew = Temporal.Now.zonedDateTimeISO().add({ months: 1 }).toInstant();
      const serviceId = `vps_${crypto.randomBytes(4).toString('hex')}`;

      await this.recordProvisionedService({
        orderId: input.orderId,
        domain: cleanDomain,
        planId: vpsPlan.id,
        planName: vpsPlan.name,
        priceDzd: vpsPlan.priceDzd,
        renewsAt: renew,
        vps: {
          provisioned,
          backupSchedule: 'Daily at 03:00 UTC (7-day retention)',
        },
      });

      await this.portal.mutateSnapshot(targetUserId, input.email, (snap) => {
        snap.vps.unshift({
          id: serviceId,
          userId: targetUserId,
          name: `vps-${provisioned.vmId}`,
          hostname: provisioned.hostname,
          planName: vpsPlan.name,
          os: provisioned.os,
          location: provisioned.location,
          publicIp: provisioned.publicIp,
          additionalIps: [],
          reverseDns: provisioned.hostname,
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
          priceDzd: vpsPlan.priceDzd,
          renewsAt: renew.toString().slice(0, 10),
          backupSchedule: 'Daily at 03:00 UTC (7-day retention)',
          createdAt: today,
        });

        const ord = snap.orders.find((o) => o.orderId === input.orderId);
        if (ord) {
          ord.paymentStatus = 'Paid';
          ord.status = 'Active';
          ord.steps = ord.steps.map((s) => ({ ...s, completed: true }));
        }

        snap.activities = addActivity(
          snap,
          'hosting',
          'VPS provisioned automatically',
          `${vpsPlan.name} (${provisioned.publicIp}) activated for ${input.orderId}`,
        );
        return snap;
      });

      await sendProvisionedWelcomeEmail({
        to: input.email,
        customerName: input.fullName,
        orderId: input.orderId,
        planName: vpsPlan.name,
        domainOrHost: provisioned.hostname,
        ipAddress: provisioned.publicIp,
        nameservers: ['ns1.virtanis.net', 'ns2.virtanis.net'],
      });

      return { status: 'active', serviceId, ipAddress: provisioned.publicIp };
    }

    // Shared Web Hosting Provisioning
    const webPlan =
      (await this.catalog.findPlan(input.planId, { includeInactive: true })) ??
      (await this.catalog.getPlans({ includeInactive: true })).plans[0] ??
      (await this.catalog.getPlans({ includeInactive: true })).plans[0];
    const pkg = await this.catalog.resolvePanelPackageMapping(webPlan);
    const plusProvider = await this.getPlusHostingProvider();
    let hostingProviderId: number | null = null;
    let internalServiceId: string | null = null;
    let operationId: string | null = null;
    let provisioned: ProvisionedHostingResult;

    if (plusProvider) {
      hostingProviderId = plusProvider.id;
      const subscription = await this.prisma.orm.Subscription.where({
        orderId: input.orderId,
      }).first();
      internalServiceId = subscription?.uuid ?? null;
      const username = this.generateHostingUsername(cleanDomain);
      const packageName =
        plusProvider.defaultPackage?.trim() ||
        (await this.catalog.resolveProviderPackageName(webPlan.id)) ||
        pkg.packageName;
      const providerKind = plusProvider.providerKind ?? 'plus_datacenter';
      const packageList = await this.providerOperations.run(
        {
          providerId: plusProvider.id,
          providerKind,
          operation: 'whm.listpkgs',
          internalServiceId,
          providerAccountRef: username,
          actorType: 'system',
          actorId: 'provisioning',
          requestSummary: { packageName, purpose: 'pre-provision-check' },
        },
        () => this.providerRuntime.listPackages(plusProvider.id),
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
          providerId: plusProvider.id,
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
          this.providerRuntime.createAccount(plusProvider.id, {
            username,
            domain: cleanDomain,
            email: input.email,
            plan: verifiedPackage.name,
          }),
      );
      operationId = created.operationId;
      const createdValue = created.value;
      const panelHost = new URL(plusProvider.endpoint).hostname;
      provisioned = {
        provider: 'plus_datacenter',
        username: createdValue.username || username,
        serverName:
          createdValue.serverName || plusProvider.defaultServer || panelHost,
        ipAddress: createdValue.ipAddress,
        controlPanelUrl: `https://${panelHost}:2083`,
        nameservers: ['ns1.virtanis.net', 'ns2.virtanis.net'],
        packageName: createdValue.packageName || verifiedPackage.name,
      };
      try {
        await this.providerOperations.run(
          {
            providerId: plusProvider.id,
            providerKind,
            operation: 'whm.start_autossl_check',
            internalServiceId,
            providerAccountRef: provisioned.username,
            actorType: 'system',
            actorId: 'provisioning',
            requestSummary: { username: provisioned.username, domain: cleanDomain },
          },
          () => this.providerRuntime.enableAutoSsl(plusProvider.id, provisioned.username),
        );
      } catch {
        // SSL issuance is asynchronous at the provider and must not fail
        // provisioning of an account that was already created.
      }
    } else {
      hostingProviderId = await this.getHostingProviderId();
      provisioned = await this.hostingPanel.createAccount(hostingProviderId, {
        domain: cleanDomain,
        email: input.email,
        planId: webPlan.id,
      });
      await this.hostingPanel.issueSsl(hostingProviderId, provisioned.username, cleanDomain);
    }

    const renew = Temporal.Now.zonedDateTimeISO().add({ years: 1 }).toInstant();
    const serviceId = `hst_${crypto.randomBytes(4).toString('hex')}`;

    await this.recordProvisionedService({
      orderId: input.orderId,
      domain: cleanDomain,
      planId: webPlan.id,
      planName: `${webPlan.name} Hosting`,
      priceDzd: webPlan.priceDzd,
      renewsAt: renew,
      hosting: {
        provisioned,
        diskLimitGb: pkg.diskGb,
        mailboxesLimit: pkg.mailboxes,
        databasesLimit: pkg.databases,
        trafficLimitGb: pkg.bandwidthGb,
        phpVersion: pkg.nodejs ? 'PHP 8.3 + Node 20' : 'PHP 8.3',
        providerId: hostingProviderId,
        internalServiceId,
        operationId,
        packageLimits: {
          bandwidthGb: pkg.bandwidthGb,
          websites: pkg.websites,
          subdomains: pkg.subdomains,
          ftpAccounts: pkg.ftpAccounts,
          inodes: pkg.inodes,
          nodejs: pkg.nodejs,
          redis: pkg.redis,
          ssl: pkg.ssl,
          backups: pkg.backups,
        },
      },
    });

    await this.portal.mutateSnapshot(targetUserId, input.email, (snap) => {
      snap.hosting.unshift({
        id: serviceId,
        userId: targetUserId,
        planId: webPlan.id,
        planName: `${webPlan.name} Hosting`,
        primaryDomain: cleanDomain,
        serverName: provisioned.serverName,
        serverLocation: 'Algiers, DZ (Tier III)',
        ipAddress: provisioned.ipAddress,
        status: 'Active',
        createdAt: today,
        renewsAt: renew.toString().slice(0, 10),
        priceDzd: webPlan.priceDzd,
        billingPeriod: 'year',
        username: provisioned.username,
        ftpHost: `ftp.${provisioned.serverName}`,
        ftpPort: 21,
        controlPanelUrl: provisioned.controlPanelUrl,
        nameservers: provisioned.nameservers,
        diskUsedGb: 0.1,
        diskLimitGb: pkg.diskGb,
        softQuota: webPlan.id === 'v-student',
        trafficUsedGb: 0,
        trafficLimitGb: pkg.diskGb * 30,
        mailboxesUsed: 0,
        mailboxesLimit: pkg.mailboxes,
        databasesUsed: 0,
        databasesLimit: pkg.databases,
        websites: [
          {
            id: `web_${crypto.randomBytes(4).toString('hex')}`,
            domain: cleanDomain,
            kind: 'Primary',
            documentRoot: '/public_html',
            phpVersion: pkg.nodejs ? 'PHP 8.3 + Node 20' : 'PHP 8.3',
            status: 'Active',
          },
        ],
      });

      const ord = snap.orders.find((o) => o.orderId === input.orderId);
      if (ord) {
        ord.paymentStatus = 'Paid';
        ord.status = 'Active';
        ord.steps = ord.steps.map((s) => ({ ...s, completed: true }));
      }

      snap.activities = addActivity(
        snap,
        'hosting',
        'Hosting provisioned automatically',
        `${webPlan.name} (${cleanDomain}) activated via ${provisioned.provider}`,
      );
      return snap;
    });

    await sendProvisionedWelcomeEmail({
      to: input.email,
      customerName: input.fullName,
      orderId: input.orderId,
      planName: `${webPlan.name} Hosting`,
      domainOrHost: cleanDomain,
      ipAddress: provisioned.ipAddress,
      nameservers: provisioned.nameservers,
    });

    return { status: 'active', serviceId, ipAddress: provisioned.ipAddress };
  }

  /**
   * Mirrors a completed provisioning into Prisma as one unit: the order
   * flips to `Active`, the subscription is activated with the credentials the
   * provider handed back, and the concrete service row is created — all or
   * nothing, so a crash can never leave an Active order without the service
   * it paid for.
   *
   * Both lookups key off the order id, which checkout writes onto the
   * subscription, so the three rows are tied to the same purchase rather than
   * guessed from plan + domain.
   *
   * The provider call that precedes this cannot be rolled back, so a failure
   * here is logged rather than thrown: the portal snapshot and the welcome
   * email must still reflect the account that now exists at the provider.
   * Each service write is guarded, so a BullMQ retry does not duplicate a
   * row that already landed.
   */
  private async recordProvisionedService(input: {
    orderId: string;
    domain: string;
    planId: string;
    planName: string;
    priceDzd: number;
    renewsAt: Temporal.Instant;
    vps?: { provisioned: ProvisionedVpsResult; backupSchedule: string };
    hosting?: {
      provisioned: ProvisionedHostingResult;
      diskLimitGb: number;
      mailboxesLimit: number;
      databasesLimit: number;
      trafficLimitGb: number;
      phpVersion: string;
      providerId?: number | null;
      internalServiceId?: string | null;
      operationId?: string | null;
      packageLimits?: {
        bandwidthGb: number;
        websites: number;
        subdomains: number;
        ftpAccounts: number;
        inodes: number;
        nodejs: boolean;
        redis: boolean;
        ssl: boolean;
        backups: boolean;
      };
    };
  }): Promise<void> {
    try {
      await this.prisma.db.transaction(
        async (tx) => {
          const order = await tx.orm.Order.where({
            orderId: input.orderId,
          }).first();

          if (order) {
            await tx.orm.Order.where({ orderId: order.orderId }).update({
              status: 'Active',
            });
          }

          const subscription = await tx.orm.Subscription.where({
            orderId: input.orderId,
          }).first();

          if (subscription && input.hosting) {
            const { provisioned, ...limits } = input.hosting;
            await tx.orm.Subscription.where({ id: subscription.id }).update({
              status: 'Active',
              username: provisioned.username,
              ftpHost: `ftp.${provisioned.serverName}`,
              ftpPort: 21,
              controlPanelUrl: provisioned.controlPanelUrl,
              nameservers: provisioned.nameservers,
              diskLimitGb: limits.diskLimitGb,
              mailboxesLimit: limits.mailboxesLimit,
              databasesLimit: limits.databasesLimit,
              trafficLimitGb: limits.trafficLimitGb,
              websites: [
                {
                  id: `web_${crypto.randomBytes(4).toString('hex')}`,
                  domain: input.domain,
                  kind: 'Primary',
                  documentRoot: '/public_html',
                  phpVersion: limits.phpVersion,
                  status: 'Active',
                },
              ],
            });
          } else if (subscription) {
            await tx.orm.Subscription.where({ id: subscription.id }).update({
              status: 'Active',
            });
          }

          if (input.vps) {
            const existing = await tx.orm.VpsServer.where({
              hostname: input.vps.provisioned.hostname,
            }).first();

            if (!existing) {
              await tx.orm.VpsServer.create({
                uuid: crypto.randomUUID(),
                userId: subscription?.userId ?? null,
                name: `vps-${input.vps.provisioned.vmId}`,
                hostname: input.vps.provisioned.hostname,
                planName: input.planName,
                os: input.vps.provisioned.os,
                location: input.vps.provisioned.location,
                publicIp: input.vps.provisioned.publicIp,
                additionalIps: [],
                reverseDns: input.vps.provisioned.hostname,
                vcpu: input.vps.provisioned.vcpu,
                ramGb: input.vps.provisioned.ramGb,
                diskGb: input.vps.provisioned.diskGb,
                diskUsedGb: 2,
                bandwidthTb: input.vps.provisioned.bandwidthTb,
                bandwidthUsedGb: 0,
                cpuPercent: 4,
                ramPercent: 12,
                sshUser: 'root',
                sshPort: 22,
                status: 'Active',
                powerState: 'Running',
                priceDzd: String(input.priceDzd),
                renewsAt: input.renewsAt,
                backupSchedule: input.vps.backupSchedule,
              });
            }
          }

          if (input.hosting && subscription) {
            const existing = await tx.orm.HostingService.where({
              subscriptionId: subscription.id,
              name: input.domain,
            }).first();

            if (!existing) {
              const createdService = await tx.orm.HostingService.create({
                subscriptionId: subscription.id,
                serviceType: 'WEBSITE',
                name: input.domain,
                status: 'Active',
                providerId: input.hosting.providerId ?? null,
                providerRef: input.hosting.provisioned.username,
                internalServiceId: input.hosting.internalServiceId ?? null,
                config: {
                  provider: input.hosting.provisioned.provider,
                  packageName: input.hosting.provisioned.packageName,
                  serverName: input.hosting.provisioned.serverName,
                  ipAddress: input.hosting.provisioned.ipAddress,
                  controlPanelUrl: input.hosting.provisioned.controlPanelUrl,
                  documentRoot: '/public_html',
                  phpVersion: input.hosting.phpVersion,
                  limits: input.hosting.packageLimits ?? null,
                } as any,
                metadata: {
                  orderId: input.orderId,
                  planId: input.planId,
                  planName: input.planName,
                  operationId: input.hosting.operationId ?? null,
                } as any,
              });
              await tx.orm.ServiceEvent.create({
                serviceId: createdService.id,
                userId: subscription.userId ?? null,
                eventType: 'PROVISIONING_COMPLETED',
                title: 'Hosting account provisioned',
                description: `Account ${input.hosting.provisioned.username} provisioned for ${input.domain}`,
                severity: 'Info',
                source: 'System',
                providerRef: input.hosting.provisioned.username,
                metadata: {
                  operationId: input.hosting.operationId ?? null,
                  orderId: input.orderId,
                } as any,
              });
            }
          }
        },
        {
          isolationLevel: 'Serializable',
          timeout: 5000,
        },
      );
    } catch (err) {
      console.error('Failed to mirror provisioning into Prisma:', formatErrorForLog(err));
    }
  }
}
