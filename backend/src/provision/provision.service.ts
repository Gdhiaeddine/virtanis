import crypto from 'node:crypto';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { SessionPayload } from '../auth/session.js';
import { HOSTING_PLANS, VPS_PLANS, mapPlanToPanelPackage } from '../lib/hosting-plans.js';
import { sendProvisionedWelcomeEmail } from '../lib/mailer.js';
import { addActivity } from '../portal/portal.helpers.js';
import { PortalRepository } from '../portal/portal.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import { DNS_PROVIDER, HOSTING_PANEL, VPS_HYPERVISOR } from '../lib/providers/providers.module.js';
import type { IDnsProvider } from '../lib/providers/dns-provider.interface.js';
import type { IHostingPanel, ProvisionedHostingResult } from '../lib/providers/hosting-panel.interface.js';
import type { IVpsHypervisor, ProvisionedVpsResult } from '../lib/providers/vps-hypervisor.interface.js';
import type {
  ProvisionBody,
  ProvisionOrderInput,
} from './provision.dto.js';

@Injectable()
export class ProvisionService {
  constructor(
    private readonly users: UsersRepository,
    private readonly portal: PortalRepository,
    @Inject(HOSTING_PANEL) private readonly hostingPanel: IHostingPanel,
    @Inject(VPS_HYPERVISOR) private readonly vpsHypervisor: IVpsHypervisor,
    @Inject(DNS_PROVIDER) private readonly dnsProvider: IDnsProvider,
  ) {}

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
    const now = new Date();
    const today = now.toISOString().slice(0, 10);

    if (input.category === 'vps') {
      const vpsPlan =
        VPS_PLANS.find((p) => p.id === input.planId) ?? VPS_PLANS[0];
      const provisioned: ProvisionedVpsResult = await this.vpsHypervisor.provisionInstance({
        planId: vpsPlan.id,
        hostname: cleanDomain,
      });

      const renew = new Date(now);
      renew.setMonth(renew.getMonth() + 1);
      const serviceId = `vps_${crypto.randomBytes(4).toString('hex')}`;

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
          renewsAt: renew.toISOString().slice(0, 10),
          backupSchedule: 'Daily at 03:00 UTC (7-day retention)',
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
      HOSTING_PLANS.find((p) => p.id === input.planId) ?? HOSTING_PLANS[0];
    const pkg = mapPlanToPanelPackage(webPlan.id);

    const provisioned: ProvisionedHostingResult = await this.hostingPanel.createAccount({
      domain: cleanDomain,
      email: input.email,
      planId: webPlan.id,
    });

    await this.hostingPanel.issueSsl(provisioned.username, cleanDomain);

    const renew = new Date(now);
    renew.setFullYear(renew.getFullYear() + 1);
    const serviceId = `hst_${crypto.randomBytes(4).toString('hex')}`;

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
        renewsAt: renew.toISOString().slice(0, 10),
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
}
