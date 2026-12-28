import crypto from 'node:crypto';
import { Temporal } from 'temporal-polyfill';
import {
  getAuthSecret,
  hashPassword,
  verifyPassword,
} from '../auth/session.js';
import {
  buildOtpAuthUri,
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpSecret,
  verifyTotpCode,
} from '../auth/totp.js';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { PortalSnapshot } from './portal.types.js';
import {
  iso,
  day,
  instantOf,
  dateOf,
  jsonOf,
  numberOf,
  syncCollection,
  type TransactionContext,
} from '../prisma/snapshot-sync.js';
import type { CollectionPlan } from '../prisma/snapshot-sync.js';

@Injectable()
export class PortalRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Builds the complete portal snapshot for one user from the database. */
  private async resolveNumericUserId(userId: string): Promise<number> {
    const parsed = Number(userId);
    if (!Number.isNaN(parsed) && Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
    const dbUser = await this.prisma.orm.User.where({ uuid: userId }).first();
    return dbUser ? dbUser.id : -1;
  }

  async getSnapshot(
    userId: string,
    email: string,
    currentSessionId?: string,
  ): Promise<PortalSnapshot> {
    const numUserId = await this.resolveNumericUserId(userId);

    const [
      profile,
      domains,
      dnsRecords,
      hostingServices,
      vpsServers,
      mailboxes,
      databases,
      sslCerts,
      backups,
      orders,
      invoices,
      transactions,
      tickets,
      activities,
      notificationsRows,
      sessions,
      securityEvents,
      hostingProviders,
      linkedHostingServices,
    ] = await Promise.all([
      this.prisma.orm.PortalProfile.where({ userId: numUserId }).first(),
      this.prisma.orm.Domain.where({ userId: numUserId }).all(),
      this.prisma.orm.DnsRecord.where({ userId: numUserId }).include('domain').all(),
      this.prisma.orm.Subscription.where({ userId: numUserId, category: 'web' }).all(),
      this.prisma.orm.VpsServer.where({ userId: numUserId }).all(),
      this.prisma.orm.EmailMailbox.where({}).include('subscription').all(),
      this.prisma.orm.HostingDatabase.where({}).include('subscription').all(),
      this.prisma.orm.SslCertificate.where({ userId: numUserId }).all(),
      this.prisma.orm.BackupRecord.where({ userId: numUserId }).all(),
      this.prisma.orm.Order.where({ userId: numUserId }).include('invoice').all(),
      this.prisma.orm.Invoice.where({ userId: numUserId }).include('itemsNormalized').all(),
      this.prisma.orm.Transaction.where({ userId: numUserId }).all(),
      this.prisma.orm.Ticket.where({ userId: numUserId }).include('replies').all(),
      this.prisma.orm.ActivityEvent.where({ userId: numUserId }).all(),
      this.prisma.orm.Notification.where({ userId: numUserId }).all(),
      this.prisma.orm.UserSession.where({ userId: numUserId }).all(),
      this.prisma.orm.SecurityEvent.where({ userId: numUserId }).all(),
      this.prisma.orm.HostingProvider.where({}).all(),
      this.prisma.orm.HostingService.where({}).all(),
    ]);

    const providerById = new Map(hostingProviders.map((p) => [p.id, p]));
    const subUuidById = new Map(hostingServices.map((s) => [s.id, s.uuid]));
    const linkedServiceBySubId = new Map<number, any>();
    for (const hs of linkedHostingServices) {
      if (hs.subscriptionId && !linkedServiceBySubId.has(hs.subscriptionId)) {
        linkedServiceBySubId.set(hs.subscriptionId, hs);
      }
    }
    const onlineVpsProvider = hostingProviders.find(
      (p) =>
        p.connectionStatus === 'Online' &&
        (p.type === 'KVM / Cloud' || p.type === 'VPS'),
    );
    const vpsProviderIntegrated = Boolean(onlineVpsProvider);

    const user = await this.prisma.orm.User.where({ uuid: userId }).first();
    const fullName = profile?.fullName ?? user?.fullName ?? 'Virtanis Client';
    const phone = profile?.phone ?? user?.phone ?? '+213 560 00 00 00';

    return {
      user: {
        id: userId,
        fullName,
        email,
        phone,
        companyName: profile?.companyName ?? '',
        address: profile?.address ?? '',
        country: profile?.country ?? 'Algeria',
        city: profile?.city ?? '',
        postalCode: profile?.postalCode ?? '',
        nifOrTaxId: profile?.nifOrTaxId ?? '',
        twoFactorEnabled: profile?.twoFactorEnabled ?? false,
        notifications: (() => {
          const raw = jsonOf(profile?.notifications, {
            domainExpiration: { email: true, dashboard: true },
            hostingRenewal: { email: true, dashboard: true },
            vpsRenewal: { email: true, dashboard: true },
            invoiceReminders: { email: true, dashboard: true, locked: true },
            paymentConfirmation: { email: true, dashboard: true, locked: true },
            serviceSuspension: { email: true, dashboard: true, locked: true },
            backupNotifications: { email: true, dashboard: true },
            ticketUpdates: { email: true, dashboard: true },
            securityAlerts: { email: true, dashboard: true, locked: true },
          }) as Record<string, unknown>;
          const { _totpSecret: _s, _pendingTotpSecret: _p, ...clean } = raw;
          return clean as PortalSnapshot['user']['notifications'];
        })(),
      },
      domains: domains.map((d) => ({
        id: d.uuid,
        userId,
        name: d.name,
        tld: d.tld,
        registrar: d.registrar,
        registeredAt: day(d.registeredAt),
        expiresAt: day(d.expiresAt),
        autoRenew: d.autoRenew,
        transferLock: d.transferLock,
        status: d.status,
        renewalPriceDzd: numberOf(d.renewalPriceDzd),
        nameservers: jsonOf(d.nameservers, []),
        usingVirtanisNs: d.usingVirtanisNs,
        contacts: jsonOf(d.contacts, {
          registrantName: '',
          registrantEmail: '',
          registrantPhone: '',
          organization: '',
          adminEmail: '',
          techEmail: '',
        }),
        isDemo: d.isDemo,
      })),
      dnsRecords: dnsRecords.map((r) => ({
        id: String(r.id),
        userId,
        domainId: r.domain?.uuid ?? String(r.domainId),
        domainName: r.domain?.name ?? '',
        type: r.type,
        name: r.name,
        value: r.value,
        ttl: r.ttl,
        priority: r.priority ?? undefined,
        protected: r.protected,
        isDemo: r.isDemo,
      })),
      hosting: hostingServices.map((s) => {
        const hs = linkedServiceBySubId.get(s.id);
        const prov = hs?.providerId ? providerById.get(hs.providerId) : undefined;
        return {
          id: s.uuid,
          userId,
          planId: s.planId,
          planName: s.planName,
          primaryDomain: s.domain,
          serverName: prov?.name ?? '',
          serverLocation: prov?.location ?? '',
          ipAddress: '',
          status: s.status,
          createdAt: day(s.createdAt),
          renewsAt: day(s.renewsAt),
          priceDzd: numberOf(s.priceDzd),
          billingPeriod: s.billingPeriod,
          username: s.username ?? '',
          ftpHost: s.ftpHost ?? '',
          ftpPort: s.ftpPort ?? 21,
          controlPanelUrl: s.controlPanelUrl ?? '',
          nameservers: jsonOf(s.nameservers, []),
          diskUsedGb: s.diskUsedGb,
          diskLimitGb: s.diskLimitGb,
          softQuota: undefined,
          trafficUsedGb: s.trafficUsedGb,
          trafficLimitGb: s.trafficLimitGb,
          mailboxesUsed: s.mailboxesUsed,
          mailboxesLimit: s.mailboxesLimit,
          databasesUsed: s.databasesUsed,
          databasesLimit: s.databasesLimit,
          websites: jsonOf(s.websites, []),
          isDemo: false,
        };
      }),
      vps: vpsServers.map((v) => ({
        id: v.uuid,
        userId,
        name: v.name,
        hostname: v.hostname,
        planName: v.planName,
        os: v.os,
        location: v.location,
        publicIp: v.publicIp,
        additionalIps: jsonOf(v.additionalIps, []),
        reverseDns: v.reverseDns ?? '',
        vcpu: v.vcpu,
        ramGb: v.ramGb,
        diskGb: v.diskGb,
        diskUsedGb: v.diskUsedGb,
        bandwidthTb: v.bandwidthTb,
        bandwidthUsedGb: v.bandwidthUsedGb,
        cpuPercent: v.cpuPercent,
        ramPercent: v.ramPercent,
        sshUser: v.sshUser,
        sshPort: v.sshPort,
        status: v.status,
        powerState: v.powerState,
        priceDzd: numberOf(v.priceDzd),
        renewsAt: day(v.renewsAt),
        backupSchedule: v.backupSchedule ?? '',
        createdAt: day(v.createdAt),
      })),
      vpsProviderIntegrated,
      vpsCapabilities: {
        power: vpsProviderIntegrated,
        console: false,
        sshKeys: false,
        osReinstall: false,
        monitoring: false,
        backups: false,
      },
      mailboxes: (() => {
        const subIds = new Set(hostingServices.map((s) => s.id));
        return mailboxes
          .filter((m) => subIds.has(m.subscriptionId))
          .map((m) => ({
            id: String(m.id),
            userId,
            hostingId: subUuidById.get(m.subscriptionId) ?? String(m.subscriptionId),
            address: m.address,
            domain: m.domain,
            quotaMb: m.quotaMb,
            usedMb: m.usedMb,
            status: m.status,
            createdAt: day(m.createdAt),
            isDemo: false,
          }));
      })(),
      databases: (() => {
        const subIds = new Set(hostingServices.map((s) => s.id));
        return databases
          .filter((d) => subIds.has(d.subscriptionId))
          .map((d) => ({
            id: String(d.id),
            userId,
            hostingId: subUuidById.get(d.subscriptionId) ?? String(d.subscriptionId),
            name: d.name,
            type: d.type,
            username: d.username,
            createdAt: day(d.createdAt),
            isDemo: false,
          }));
      })(),
      sslCertificates: sslCerts.map((c) => ({
        id: c.uuid,
        userId,
        hostingId: c.subscriptionId?.toString(),
        domain: c.domain,
        issuer: c.issuer,
        type: c.type,
        issuedAt: day(c.issuedAt),
        expiresAt: day(c.expiresAt),
        status: c.status,
        autoRenew: c.autoRenew,
        isDemo: c.isDemo,
      })),
      backups: backups.map((b) => ({
        id: b.uuid,
        userId,
        serviceId: b.serviceId,
        serviceName: b.serviceName,
        targetName: b.targetName,
        serviceType: b.serviceType,
        createdAt: iso(b.createdAt),
        sizeGb: b.sizeGb,
        backupType: b.backupType,
        retentionUntil: iso(b.retentionUntil),
        status: b.status,
        downloadSupported: b.downloadSupported,
        isDemo: b.isDemo,
      })),
      orders: orders.map((o) => ({
        orderId: o.orderId,
        userId,
        product: o.productLabel ?? `${o.planName} (${o.domainName})`,
        category: o.category === 'vps' ? 'VPS' : 'Web Hosting',
        domainName: o.domainName ?? '',
        amountDzd: numberOf(o.totalAmountDzd),
        paymentMethod: o.paymentMethod,
        paymentStatus: o.status === 'Paid' ? 'Paid' : 'Review',
        status: o.status === 'Paid' ? 'Active' : 'Payment Review',
        invoiceId: o.invoice?.uuid ?? '',
        createdAt: day(o.createdAt),
        steps: [
          { label: 'Order placed', completed: true },
          { label: 'Payment verification', completed: o.status === 'Paid' },
          { label: 'Provisioning', completed: o.status === 'Paid' },
        ],
        isDemo: false,
      })),
      invoices: invoices.map((i) => ({
        id: i.uuid,
        invoiceNumber: i.invoiceNumber,
        userId,
        issueDate: day(i.issueDate),
        dueDate: day(i.dueDate),
        description: i.description,
        items: jsonOf(i.items, []),
        subtotalDzd: numberOf(i.subtotalDzd),
        taxDzd: numberOf(i.taxDzd),
        totalDzd: numberOf(i.totalDzd),
        status: i.status,
        paymentMethod: i.paymentMethod ?? undefined,
        isDemo: false,
      })),
      transactions: transactions.map((t) => ({
        id: t.uuid,
        userId,
        date: day(t.date),
        invoiceNumber: t.invoiceNumber,
        paymentMethod: t.paymentMethod,
        amountDzd: numberOf(t.amountDzd),
        status: t.status,
        reference: t.reference,
        isDemo: false,
      })),
      tickets: tickets.map((t) => {
        const replies = (t.replies ?? []).map((r: any) => ({
          id: r.uuid,
          authorName: r.authorName,
          authorRole: r.authorRole as 'customer' | 'support',
          message: r.message,
          attachmentName: r.attachmentName,
          createdAt: iso(r.createdAt),
        }));
        const deptMap: Record<string, string> = {
          Technical_Support: 'Technical Support',
          Billing: 'Billing',
          Domains: 'Domains',
          VPS: 'VPS',
          Sales: 'Sales',
        };
        return {
          id: t.uuid,
          ticketNumber: t.ticketNumber,
          userId,
          subject: t.subject,
          department: deptMap[t.department] ?? t.department,
          relatedService: t.relatedService ?? undefined,
          priority: t.priority,
          status: t.status,
          createdAt: iso(t.createdAt),
          updatedAt: iso(t.updatedAt),
          replies,
          isDemo: false,
        };
      }),
      activities: activities.map((a) => ({
        id: String(a.id),
        userId,
        type: a.type as any,
        title: a.title,
        detail: a.detail,
        createdAt: iso(a.createdAt),
        isDemo: false,
      })),
      notifications: [...notificationsRows]
        .sort((a, b) =>
          String(b.createdAt).localeCompare(String(a.createdAt)),
        )
        .slice(0, 50)
        .map((n) => ({
          id: String(n.id),
          type: n.type,
          title: n.title,
          message: n.message,
          read: n.read,
          createdAt: iso(n.createdAt),
          data: (n.data as Record<string, unknown> | null) ?? null,
        })),
      unreadNotificationsCount: notificationsRows.filter((n) => !n.read).length,
      sessions: sessions.map((s) => {
        const isCurrent = currentSessionId ? s.id === currentSessionId : s.current;
        return {
          id: s.id,
          device: s.device,
          browser: s.browser,
          ipAddress: s.ipAddress,
          lastActivity: isCurrent ? 'Active now' : iso(s.lastActivity),
          current: isCurrent,
        };
      }),
      securityEvents: securityEvents.map((e) => ({
        id: e.id,
        event: e.description,
        ipAddress: e.ipAddress,
        location: '',
        createdAt: iso(e.createdAt),
      })),
    };
  }

  /**
   * Mutates the portal snapshot. The updater receives the current snapshot,
   * applies its changes, and returns the modified snapshot. This method then
   * writes only the changed fields back to the database.
   */
  async mutateSnapshot(
    userId: string,
    email: string,
    updater: (snap: PortalSnapshot) => PortalSnapshot | Promise<PortalSnapshot>,
    currentSessionId?: string,
  ): Promise<PortalSnapshot> {
    const current = await this.getSnapshot(userId, email, currentSessionId);
    const updated = await updater(current);
    const numUserId = await this.resolveNumericUserId(userId);

    await this.prisma.transaction(async (tx) => {
      // Profile
      if (current.user !== updated.user) {
        const p = updated.user;
        const existingProfile = await tx.orm.PortalProfile.where({
          userId: numUserId,
        }).first();
        const existingNotifs =
          existingProfile?.notifications &&
          typeof existingProfile.notifications === 'object'
            ? (existingProfile.notifications as Record<string, unknown>)
            : {};
        const mergedNotifications: Record<string, unknown> = {
          ...p.notifications,
          ...(typeof existingNotifs._totpSecret === 'string'
            ? { _totpSecret: existingNotifs._totpSecret }
            : {}),
          ...(typeof existingNotifs._pendingTotpSecret === 'string'
            ? { _pendingTotpSecret: existingNotifs._pendingTotpSecret }
            : {}),
        };
        if (existingProfile) {
          await tx.orm.PortalProfile.where({ userId: numUserId }).update({
            fullName: p.fullName,
            phone: p.phone,
            companyName: p.companyName,
            address: p.address,
            country: p.country,
            city: p.city,
            postalCode: p.postalCode,
            nifOrTaxId: p.nifOrTaxId,
            twoFactorEnabled: p.twoFactorEnabled,
            notifications: mergedNotifications as PortalSnapshot['user']['notifications'],
            updatedAt: new Date(),
          });
        } else {
          await tx.orm.PortalProfile.create({
            userId: numUserId,
            fullName: p.fullName,
            email: p.email,
            phone: p.phone,
            companyName: p.companyName,
            address: p.address,
            country: p.country,
            city: p.city,
            postalCode: p.postalCode,
            nifOrTaxId: p.nifOrTaxId,
            twoFactorEnabled: p.twoFactorEnabled,
            notifications: mergedNotifications as PortalSnapshot['user']['notifications'],
            createdAt: Temporal.Now.instant(),
          });
        }
      }

      // Domains
      await this.syncDomains(tx, numUserId, updated.domains);

      // DNS Records
      await this.syncDnsRecords(tx, numUserId, updated.dnsRecords);

      // Hosting (via Subscription)
      await this.syncHosting(tx, numUserId, updated.hosting);

      // VPS
      await this.syncVps(tx, numUserId, updated.vps);

      // Mailboxes
      await this.syncMailboxes(tx, numUserId, updated.mailboxes);

      // Databases
      await this.syncDatabases(tx, numUserId, updated.databases);

      // SSL Certificates
      await this.syncSslCerts(tx, numUserId, updated.sslCertificates);

      // Backups
      await this.syncBackups(tx, numUserId, updated.backups);

      // Orders
      await this.syncOrders(tx, numUserId, updated.orders);

      // Invoices
      await this.syncInvoices(tx, numUserId, updated.invoices);

      // Transactions
      await this.syncTransactions(tx, numUserId, updated.transactions);

      // Tickets + Replies
      await this.syncTickets(tx, numUserId, updated.tickets);

      // Activities
      await this.syncActivities(tx, numUserId, updated.activities);

      // Sessions
      await this.syncSessions(tx, numUserId, updated.sessions);

      // Security Events (append-only)
      await this.syncSecurityEvents(tx, numUserId, updated.securityEvents);
    });

    return updated;
  }

  private async syncDomains(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['domains'],
  ) {
    const existing = await tx.orm.Domain.where({ userId }).all();
    const plan: CollectionPlan<PortalSnapshot['domains'][0]> = {
      model: 'Domain',
      id: (r) => r.id,
      keyOf: (r) => r.uuid,
      project: (r) => ({
        id: r.uuid,
        userId: r.userId,
        name: r.name,
        tld: r.tld,
        registrar: r.registrar,
        registeredAt: r.registeredAt,
        expiresAt: r.expiresAt,
        autoRenew: r.autoRenew,
        transferLock: r.transferLock,
        status: r.status,
        renewalPriceDzd: r.renewalPriceDzd,
        currency: 'DZD',
        nameservers: r.nameservers,
        usingVirtanisNs: r.usingVirtanisNs,
        contacts: r.contacts,
        isDemo: r.isDemo,
      }),
      columns: (r) => ({
        name: r.name,
        tld: r.tld,
        registrar: r.registrar,
        registeredAt: instantOf(r.registeredAt),
        expiresAt: instantOf(r.expiresAt),
        autoRenew: r.autoRenew,
        transferLock: r.transferLock,
        status: r.status,
        renewalPriceDzd: String(r.renewalPriceDzd),
        currency: 'DZD',
        nameservers: r.nameservers,
        usingVirtanisNs: r.usingVirtanisNs,
        contacts: r.contacts,
        isDemo: r.isDemo,
        updatedAt: new Date(),
      }),
      insertOnly: (r) => ({
        uuid: r.id,
        userId,
        createdAt: instantOf(r.registeredAt),
      }),
    };
    await syncCollection(tx, plan, existing, records);
  }

  private async syncDnsRecords(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['dnsRecords'],
  ) {
    const existing = await tx.orm.DnsRecord.where({ userId }).all();
    const plan: CollectionPlan<PortalSnapshot['dnsRecords'][0]> = {
      model: 'DnsRecord',
      id: (r) => r.id,
      keyOf: (r) => r.uuid,
      project: (r) => ({
        id: r.uuid,
        domainId: r.domainId,
        domainName: r.domain?.name ?? '',
        userId: r.userId,
        type: r.type,
        name: r.name,
        value: r.value,
        ttl: r.ttl,
        priority: r.priority,
        protected: r.protected,
        isDemo: r.isDemo,
      }),
      columns: (r) => ({
        domainId: r.domainId,
        userId: r.userId,
        type: r.type,
        name: r.name,
        value: r.value,
        ttl: r.ttl,
        priority: r.priority,
        protected: r.protected,
        isDemo: r.isDemo,
        updatedAt: new Date(),
      }),
      insertOnly: (r) => ({
        uuid: r.id,
        createdAt: Temporal.Now.instant(),
      }),
    };
    await syncCollection(tx, plan, existing, records);
  }

  private async syncHosting(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['hosting'],
  ) {
    // Hosting is stored on Subscription (category = web)
    const existing = await tx.orm.Subscription.where({ userId, category: 'web' }).all();
    const plan: CollectionPlan<PortalSnapshot['hosting'][0]> = {
      model: 'Subscription',
      id: (r) => r.id,
      keyOf: (r) => r.uuid,
      project: (r) => ({
        id: r.uuid,
        userId: String(r.userId),
        planId: r.planId,
        planName: r.planName,
        primaryDomain: r.domain,
        serverName: r.serverName ?? '',
        serverLocation: r.serverLocation ?? '',
        ipAddress: r.ipAddress ?? '',
        status: r.status,
        createdAt: day(r.createdAt),
        renewsAt: day(r.renewsAt),
        priceDzd: numberOf(r.priceDzd),
        billingPeriod: r.billingPeriod,
        username: r.username ?? '',
        ftpHost: r.ftpHost ?? '',
        ftpPort: r.ftpPort ?? 21,
        controlPanelUrl: r.controlPanelUrl ?? '',
        nameservers: jsonOf(r.nameservers, []),
        diskUsedGb: r.diskUsedGb,
        diskLimitGb: r.diskLimitGb,
        softQuota: r.softQuota,
        trafficUsedGb: r.trafficUsedGb,
        trafficLimitGb: r.trafficLimitGb,
        mailboxesUsed: r.mailboxesUsed,
        mailboxesLimit: r.mailboxesLimit,
        databasesUsed: r.databasesUsed,
        databasesLimit: r.databasesLimit,
        websites: jsonOf(r.websites, []),
        isDemo: r.isDemo,
      }),
      columns: (r) => ({
        planId: r.planId,
        planName: r.planName,
        domain: r.primaryDomain,
        status: r.status,
        priceDzd: String(r.priceDzd),
        billingPeriod: r.billingPeriod,
        renewsAt: instantOf(r.renewsAt),
        username: r.username,
        ftpHost: r.ftpHost,
        ftpPort: r.ftpPort,
        controlPanelUrl: r.controlPanelUrl,
        nameservers: r.nameservers,
        diskUsedGb: r.diskUsedGb,
        diskLimitGb: r.diskLimitGb,
        softQuota: r.softQuota,
        trafficUsedGb: r.trafficUsedGb,
        trafficLimitGb: r.trafficLimitGb,
        mailboxesUsed: r.mailboxesUsed,
        mailboxesLimit: r.mailboxesLimit,
        databasesUsed: r.databasesUsed,
        databasesLimit: r.databasesLimit,
        websites: r.websites,
        isDemo: r.isDemo,
        updatedAt: new Date(),
      }),
      insertOnly: (r) => ({
        uuid: r.id,
        userId,
        category: 'web',
        createdAt: instantOf(r.createdAt),
      }),
    };
    await syncCollection(tx, plan, existing, records);
  }

  private async syncVps(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['vps'],
  ) {
    const existing = await tx.orm.VpsServer.where({ userId }).all();
    const plan: CollectionPlan<PortalSnapshot['vps'][0]> = {
      model: 'VpsServer',
      id: (r) => r.id,
      keyOf: (r) => r.uuid,
      project: (r) => ({
        id: r.uuid,
        userId: String(r.userId),
        name: r.name,
        hostname: r.hostname,
        planName: r.planName,
        os: r.os,
        location: r.location,
        publicIp: r.publicIp,
        additionalIps: r.additionalIps,
        reverseDns: r.reverseDns,
        vcpu: r.vcpu,
        ramGb: r.ramGb,
        diskGb: r.diskGb,
        diskUsedGb: r.diskUsedGb,
        bandwidthTb: r.bandwidthTb,
        bandwidthUsedGb: r.bandwidthUsedGb,
        cpuPercent: r.cpuPercent,
        ramPercent: r.ramPercent,
        sshUser: r.sshUser,
        sshPort: r.sshPort,
        status: r.status,
        powerState: r.powerState,
        priceDzd: numberOf(r.priceDzd),
        currency: 'DZD',
        renewsAt: day(r.renewsAt),
        backupSchedule: r.backupSchedule,
        createdAt: day(r.createdAt),
        isDemo: r.isDemo,
      }),
      columns: (r) => ({
        name: r.name,
        hostname: r.hostname,
        planName: r.planName,
        os: r.os,
        location: r.location,
        publicIp: r.publicIp,
        additionalIps: r.additionalIps,
        reverseDns: r.reverseDns,
        vcpu: r.vcpu,
        ramGb: r.ramGb,
        diskGb: r.diskGb,
        diskUsedGb: r.diskUsedGb,
        bandwidthTb: r.bandwidthTb,
        bandwidthUsedGb: r.bandwidthUsedGb,
        cpuPercent: r.cpuPercent,
        ramPercent: r.ramPercent,
        sshUser: r.sshUser,
        sshPort: r.sshPort,
        status: r.status,
        powerState: r.powerState,
        priceDzd: String(r.priceDzd),
        currency: 'DZD',
        renewsAt: instantOf(r.renewsAt),
        backupSchedule: r.backupSchedule,
        updatedAt: new Date(),
      }),
      insertOnly: (r) => ({
        uuid: r.id,
        userId,
        createdAt: instantOf(r.createdAt),
      }),
    };
    await syncCollection(tx, plan, existing, records);
  }

  private async syncMailboxes(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['mailboxes'],
  ) {
    const subs = await tx.orm.Subscription.where({ userId, category: 'web' }).all();
    const subIds = new Set(subs.map((s) => s.id));
    const allMailboxes = await tx.orm.EmailMailbox.where({}).all();
    const existing = allMailboxes.filter((m) => subIds.has(m.subscriptionId));
    const plan: CollectionPlan<PortalSnapshot['mailboxes'][0]> = {
      model: 'EmailMailbox',
      id: (r) => r.id,
      keyOf: (r) => String(r.id),
      project: (r) => ({
        id: String(r.id),
        userId: String(userId),
        hostingId: String(r.subscriptionId),
        address: r.address,
        domain: r.domain,
        quotaMb: r.quotaMb,
        usedMb: r.usedMb,
        status: r.status,
        createdAt: day(r.createdAt),
        isDemo: false,
      }),
      columns: (r) => ({
        subscriptionId: Number(r.hostingId),
        address: r.address,
        domain: r.domain,
        quotaMb: r.quotaMb,
        usedMb: r.usedMb,
        status: r.status,
        updatedAt: new Date(),
      }),
      insertOnly: (r) => ({
        subscriptionId: Number(r.hostingId),
        address: r.address,
        domain: r.domain,
        quotaMb: r.quotaMb,
        usedMb: r.usedMb,
        status: r.status,
        createdAt: instantOf(r.createdAt),
      }),
    };
    await syncCollection(tx, plan, existing, records);
  }

  private async syncDatabases(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['databases'],
  ) {
    const subs = await tx.orm.Subscription.where({ userId, category: 'web' }).all();
    const subIds = new Set(subs.map((s) => s.id));
    const allDatabases = await tx.orm.HostingDatabase.where({}).all();
    const existing = allDatabases.filter((d) => subIds.has(d.subscriptionId));
    const plan: CollectionPlan<PortalSnapshot['databases'][0]> = {
      model: 'HostingDatabase',
      id: (r) => r.id,
      keyOf: (r) => String(r.id),
      project: (r) => ({
        id: String(r.id),
        userId: String(userId),
        hostingId: String(r.subscriptionId),
        name: r.name,
        type: r.type,
        username: r.username,
        createdAt: day(r.createdAt),
        isDemo: false,
      }),
      columns: (r) => ({
        subscriptionId: Number(r.hostingId),
        name: r.name,
        type: r.type,
        username: r.username,
        updatedAt: new Date(),
      }),
      insertOnly: (r) => ({
        subscriptionId: Number(r.hostingId),
        name: r.name,
        type: r.type,
        username: r.username,
        createdAt: instantOf(r.createdAt),
      }),
    };
    await syncCollection(tx, plan, existing, records);
  }

  private async syncSslCerts(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['sslCertificates'],
  ) {
    const existing = await tx.orm.SslCertificate.where({ userId }).all();
    const plan: CollectionPlan<PortalSnapshot['sslCertificates'][0]> = {
      model: 'SslCertificate',
      id: (r) => r.id,
      keyOf: (r) => r.uuid,
      project: (r) => ({
        id: r.uuid,
        userId: r.userId,
        hostingId: r.hostingId,
        domain: r.domain,
        issuer: r.issuer,
        type: r.type,
        issuedAt: r.issuedAt,
        expiresAt: r.expiresAt,
        status: r.status,
        autoRenew: r.autoRenew,
        isDemo: r.isDemo,
      }),
      columns: (r) => ({
        userId: r.userId,
        subscriptionId: r.hostingId,
        domain: r.domain,
        issuer: r.issuer,
        type: r.type,
        issuedAt: instantOf(r.issuedAt),
        expiresAt: instantOf(r.expiresAt),
        status: r.status,
        autoRenew: r.autoRenew,
        isDemo: r.isDemo,
        updatedAt: new Date(),
      }),
      insertOnly: (r) => ({
        uuid: r.id,
        userId,
        domain: r.domain,
        issuer: r.issuer,
        type: r.type,
        issuedAt: instantOf(r.issuedAt),
        expiresAt: instantOf(r.expiresAt),
        status: r.status,
        autoRenew: r.autoRenew,
        isDemo: r.isDemo,
        createdAt: instantOf(r.issuedAt),
      }),
    };
    await syncCollection(tx, plan, existing, records);
  }

  private async syncBackups(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['backups'],
  ) {
    const existing = await tx.orm.BackupRecord.where({ userId }).all();
    const plan: CollectionPlan<PortalSnapshot['backups'][0]> = {
      model: 'BackupRecord',
      id: (r) => r.id,
      keyOf: (r) => r.uuid,
      project: (r) => ({
        id: r.uuid,
        userId: r.userId,
        serviceId: r.serviceId,
        serviceName: r.serviceName,
        targetName: r.targetName,
        serviceType: r.serviceType,
        createdAt: r.createdAt,
        sizeGb: r.sizeGb,
        backupType: r.backupType,
        retentionUntil: r.retentionUntil,
        status: r.status,
        downloadSupported: r.downloadSupported,
        isDemo: r.isDemo,
      }),
      columns: (r) => ({
        serviceId: r.serviceId,
        targetName: r.targetName,
        serviceName: r.serviceName,
        serviceType: r.serviceType,
        backupType: r.backupType,
        sizeGb: r.sizeGb,
        retentionUntil: instantOf(r.retentionUntil),
        status: r.status,
        downloadSupported: r.downloadSupported,
        isDemo: r.isDemo,
        updatedAt: new Date(),
      }),
      insertOnly: (r) => ({
        uuid: r.id,
        userId,
        serviceId: r.serviceId,
        targetName: r.targetName,
        serviceName: r.serviceName,
        serviceType: r.serviceType,
        backupType: r.backupType,
        createdAt: instantOf(r.createdAt),
        sizeGb: r.sizeGb,
        retentionUntil: instantOf(r.retentionUntil),
        status: r.status,
        downloadSupported: r.downloadSupported,
        isDemo: r.isDemo,
      }),
    };
    await syncCollection(tx, plan, existing, records);
  }

  private async syncOrders(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['orders'],
  ) {
    const existing = await tx.orm.Order.where({ userId }).all();
    const plan: CollectionPlan<PortalSnapshot['orders'][0]> = {
      model: 'Order',
      id: (r) => r.orderId,
      keyOf: (r) => r.orderId,
      project: (r) => ({
        orderId: r.orderId,
        userId: r.userId,
        product: r.product,
        category: r.category,
        domainName: r.domainName,
        amountDzd: r.amountDzd,
        paymentMethod: r.paymentMethod,
        paymentStatus: r.paymentStatus,
        status: r.status,
        invoiceId: r.invoiceId,
        createdAt: r.createdAt,
        steps: r.steps,
        isDemo: r.isDemo,
      }),
      columns: (r) => ({
        userId,
        orderId: r.orderId,
        email: '',
        fullName: '',
        phone: '',
        planId: r.category === 'VPS' ? 'v-vps-2' : 'v-business',
        planName: r.product,
        category: r.category === 'VPS' ? 'vps' : 'web',
        domainOption: 'existing',
        domainName: r.domainName || null,
        domainPriceDzd: '0',
        totalAmountDzd: String(r.amountDzd),
        currency: 'DZD',
        paymentMethod: 'CIB',
        receiptRef: null,
        status: r.paymentStatus === 'Paid' ? 'Paid' : 'Pending_Payment',
        notes: null,
        updatedAt: new Date(),
      }),
      insertOnly: (r) => ({
        uuid: `ord_${crypto.randomBytes(8).toString('hex')}`,
        userId,
        orderId: r.orderId,
        email: '',
        fullName: '',
        phone: '',
        planId: r.category === 'VPS' ? 'v-vps-2' : 'v-business',
        planName: r.product,
        category: r.category === 'VPS' ? 'vps' : 'web',
        domainOption: 'existing',
        domainName: r.domainName || null,
        domainPriceDzd: '0',
        totalAmountDzd: String(r.amountDzd),
        currency: 'DZD',
        paymentMethod: 'CIB',
        receiptRef: null,
        status: r.paymentStatus === 'Paid' ? 'Paid' : 'Pending_Payment',
        notes: null,
        createdAt: instantOf(r.createdAt),
      }),
    };
    await syncCollection(tx, plan, existing, records);
  }

  private async syncInvoices(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['invoices'],
  ) {
    const existing = await tx.orm.Invoice.where({ userId }).all();
    const plan: CollectionPlan<PortalSnapshot['invoices'][0]> = {
      model: 'Invoice',
      id: (r) => r.id,
      keyOf: (r) => r.uuid,
      project: (r) => ({
        id: r.uuid,
        invoiceNumber: r.invoiceNumber,
        userId: r.userId,
        issueDate: r.issueDate,
        dueDate: r.dueDate,
        description: r.description,
        items: r.items,
        subtotalDzd: r.subtotalDzd,
        taxDzd: r.taxDzd,
        totalDzd: r.totalDzd,
        status: r.status,
        paymentMethod: r.paymentMethod,
        isDemo: r.isDemo,
      }),
      columns: (r) => ({
        userId,
        invoiceNumber: r.invoiceNumber,
        orderId: 0, // would need order mapping
        description: r.description,
        items: r.items,
        subtotalDzd: String(r.subtotalDzd),
        taxDzd: String(r.taxDzd),
        totalDzd: String(r.totalDzd),
        currency: 'DZD',
        status: r.status,
        paymentMethod: r.paymentMethod,
        issueDate: instantOf(r.issueDate),
        dueDate: instantOf(r.dueDate),
        isDemo: r.isDemo,
        updatedAt: new Date(),
      }),
      insertOnly: (r) => ({
        uuid: r.id,
        userId,
        invoiceNumber: r.invoiceNumber,
        orderId: 0,
        description: r.description,
        items: r.items,
        subtotalDzd: String(r.subtotalDzd),
        taxDzd: String(r.taxDzd),
        totalDzd: String(r.totalDzd),
        currency: 'DZD',
        status: r.status,
        paymentMethod: r.paymentMethod,
        issueDate: instantOf(r.issueDate),
        dueDate: instantOf(r.dueDate),
        createdAt: instantOf(r.issueDate),
      }),
    };
    await syncCollection(tx, plan, existing, records);
  }

  private async syncTransactions(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['transactions'],
  ) {
    const existing = await tx.orm.Transaction.where({ userId }).all();
    const plan: CollectionPlan<PortalSnapshot['transactions'][0]> = {
      model: 'Transaction',
      id: (r) => r.id,
      keyOf: (r) => r.uuid,
      project: (r) => ({
        id: r.uuid,
        userId: r.userId,
        date: r.date,
        invoiceNumber: r.invoiceNumber,
        paymentMethod: r.paymentMethod,
        amountDzd: r.amountDzd,
        status: r.status,
        reference: r.reference,
        isDemo: r.isDemo,
      }),
      columns: (r) => ({
        userId,
        date: instantOf(r.date),
        invoiceNumber: r.invoiceNumber,
        paymentMethod: r.paymentMethod,
        amountDzd: String(r.amountDzd),
        currency: 'DZD',
        status: r.status,
        reference: r.reference,
        updatedAt: new Date(),
      }),
      insertOnly: (r) => ({
        uuid: r.id,
        userId,
        date: instantOf(r.date),
        invoiceNumber: r.invoiceNumber,
        paymentMethod: r.paymentMethod,
        amountDzd: String(r.amountDzd),
        currency: 'DZD',
        status: r.status,
        reference: r.reference,
        createdAt: instantOf(r.date),
      }),
    };
    await syncCollection(tx, plan, existing, records);
  }

  private async syncTickets(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['tickets'],
  ) {
    const existing = await tx.orm.Ticket.where({ userId }).all();
    const plan: CollectionPlan<PortalSnapshot['tickets'][0]> = {
      model: 'Ticket',
      id: (r) => r.id,
      keyOf: (r) => r.uuid,
      project: (r) => ({
        id: r.uuid,
        ticketNumber: r.ticketNumber,
        userId: r.userId,
        subject: r.subject,
        department: r.department,
        relatedService: r.relatedService,
        priority: r.priority,
        status: r.status,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        replies: r.replies,
        isDemo: r.isDemo,
      }),
      columns: (r) => ({
        userId,
        ticketNumber: r.ticketNumber,
        subject: r.subject,
        department: r.department,
        relatedService: r.relatedService,
        priority: r.priority,
        status: r.status,
        updatedAt: new Date(),
      }),
      insertOnly: (r) => ({
        uuid: r.id,
        userId,
        ticketNumber: r.ticketNumber,
        subject: r.subject,
        department: r.department,
        relatedService: r.relatedService,
        priority: r.priority,
        status: r.status,
        createdAt: instantOf(r.createdAt),
      }),
    };
    await syncCollection(tx, plan, existing, records);

    // Replies are append-only per ticket, and only tickets owned by this user
    // may receive them.
    for (const ticket of records) {
      // Need numeric ticket id for FK
      const dbTicket = await tx.orm.Ticket.where({
        uuid: ticket.id,
        userId,
      }).first();
      if (!dbTicket || dbTicket.userId !== userId) continue;
      const existingReplies = await tx.orm.TicketReply.where({ ticketId: dbTicket.id }).all();
      for (const reply of ticket.replies) {
        // TicketReply uses numeric id; match by author + message + createdAt as proxy
        const exists = existingReplies.some(
          (r) =>
            r.authorName === reply.authorName &&
            r.message === reply.message &&
            iso(r.createdAt) === reply.createdAt,
        );
        if (!exists) {
          await tx.orm.TicketReply.create({
            ticketId: dbTicket.id,
            authorName: reply.authorName,
            authorRole: reply.authorRole,
            message: reply.message,
            attachmentName: reply.attachmentName,
            createdAt: instantOf(reply.createdAt),
          });
        }
      }
    }
  }

  private async syncActivities(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['activities'],
  ) {
    const existing = await tx.orm.ActivityEvent.where({ userId }).all();
    const plan: CollectionPlan<PortalSnapshot['activities'][0]> = {
      model: 'ActivityEvent',
      id: (r) => r.id,
      keyOf: (r) => r.id,
      project: (r) => ({
        id: r.id,
        userId: r.userId,
        type: r.type,
        title: r.title,
        detail: r.detail,
        createdAt: r.createdAt,
        isDemo: r.isDemo,
      }),
      columns: (r) => ({
        userId,
        type: r.type,
        title: r.title,
        detail: r.detail,
        updatedAt: new Date(),
      }),
      insertOnly: (r) => ({
        id: r.id,
        userId,
        type: r.type,
        title: r.title,
        detail: r.detail,
        createdAt: instantOf(r.createdAt),
      }),
    };
    await syncCollection(tx, plan, existing, records);
  }

  private async syncSessions(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['sessions'],
  ) {
    const existing = await tx.orm.UserSession.where({ userId }).all();
    const plan: CollectionPlan<PortalSnapshot['sessions'][0]> = {
      model: 'UserSession',
      id: (r) => r.id,
      keyOf: (r) => r.id,
      project: (r) => ({
        id: r.id,
        device: r.device,
        browser: r.browser,
        ipAddress: r.ipAddress,
        lastActivity: r.lastActivity,
        current: r.current,
      }),
      columns: (r) => ({
        device: r.device,
        browser: r.browser,
        ipAddress: r.ipAddress,
        lastActivity: r.current ? Temporal.Now.instant() : instantOf(r.lastActivity),
        current: r.current,
        expiresAt: Temporal.Now.instant().add({ hours: 24 * 7 }),
      }),
      insertOnly: (r) => ({
        id: r.id,
        userId,
        device: r.device,
        browser: r.browser,
        ipAddress: r.ipAddress,
        lastActivity: r.current ? Temporal.Now.instant() : instantOf(r.lastActivity),
        current: r.current,
        expiresAt: Temporal.Now.instant().add({ hours: 24 * 7 }),
        createdAt: Temporal.Now.instant(),
      }),
    };
    await syncCollection(tx, plan, existing, records);
  }

  private async syncSecurityEvents(
    tx: TransactionContext,
    userId: number,
    records: PortalSnapshot['securityEvents'],
  ) {
    // Append-only
    const existing = await tx.orm.SecurityEvent.where({ userId }).all();
    const existingIds = new Set(existing.map((e: { id: string }) => e.id));
    for (const event of records) {
      if (!existingIds.has(event.id)) {
        await tx.orm.SecurityEvent.create({
          id: event.id,
          userId,
          eventType: 'LOGIN_SUCCESS',
          severity: 'Medium',
          ipAddress: event.ipAddress,
          userAgent: '',
          description: `${event.event} - ${event.location}`,
          metadata: {},
          acknowledged: false,
          createdAt: instantOf(event.createdAt),
        });
      }
    }
  }

  async changeUserPassword(
    userUuid: string,
    currentPassword: string,
    newPassword: string,
    keepSessionId?: string,
  ): Promise<void> {
    if (!currentPassword || !newPassword || newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters');
    }

    const dbUser = await this.prisma.orm.User.where({ uuid: userUuid }).first();
    if (!dbUser) {
      throw new Error('User account not found');
    }
    if (!verifyPassword(currentPassword, dbUser.passwordHash)) {
      throw new Error('Current password is incorrect');
    }

    await this.prisma.transaction(async (tx) => {
      await tx.orm.User.where({ id: dbUser.id }).update({
        passwordHash: hashPassword(newPassword),
      });
      const sessions = await tx.orm.UserSession.where({ userId: dbUser.id }).all();
      for (const s of sessions) {
        if (!keepSessionId || s.id !== keepSessionId) {
          await tx.orm.UserSession.where({ id: s.id }).delete();
        }
      }
    });
  }

  private async ensurePortalProfile(dbUser: {
    id: number;
    fullName: string | null;
    email: string;
    phone: string | null;
    twoFactorEnabled: boolean;
  }) {
    const existing = await this.prisma.orm.PortalProfile.where({
      userId: dbUser.id,
    }).first();
    if (existing) return existing;

    return this.prisma.orm.PortalProfile.create({
      userId: dbUser.id,
      fullName: dbUser.fullName ?? 'Virtanis Client',
      email: dbUser.email,
      phone: dbUser.phone ?? '',
      twoFactorEnabled: dbUser.twoFactorEnabled,
      notifications: {
        domainExpiration: { email: true, dashboard: true },
        hostingRenewal: { email: true, dashboard: true },
        vpsRenewal: { email: true, dashboard: true },
        invoiceReminders: { email: true, dashboard: true, locked: true },
        paymentConfirmation: { email: true, dashboard: true, locked: true },
        serviceSuspension: { email: true, dashboard: true, locked: true },
        backupNotifications: { email: true, dashboard: true },
        ticketUpdates: { email: true, dashboard: true },
        securityAlerts: { email: true, dashboard: true, locked: true },
      },
      createdAt: Temporal.Now.instant(),
    });
  }

  async setupTwoFactor(
    userUuid: string,
    email: string,
  ): Promise<{ secret: string; otpauthUrl: string }> {
    const dbUser = await this.prisma.orm.User.where({ uuid: userUuid }).first();
    if (!dbUser) throw new Error('User account not found');

    const profile = await this.ensurePortalProfile(dbUser);

    const secret = generateTotpSecret();
    const encrypted = encryptTotpSecret(secret, getAuthSecret());
    const existingNotifs =
      profile.notifications && typeof profile.notifications === 'object'
        ? (profile.notifications as Record<string, unknown>)
        : {};

    await this.prisma.orm.PortalProfile.where({ userId: dbUser.id }).update({
      notifications: { ...existingNotifs, _pendingTotpSecret: encrypted },
      updatedAt: new Date(),
    });

    return {
      secret,
      otpauthUrl: buildOtpAuthUri(secret, email),
    };
  }

  async enableTwoFactor(userUuid: string, code: string): Promise<void> {
    const dbUser = await this.prisma.orm.User.where({ uuid: userUuid }).first();
    if (!dbUser) throw new Error('User account not found');

    const profile = await this.prisma.orm.PortalProfile.where({
      userId: dbUser.id,
    }).first();
    const existingNotifs =
      profile?.notifications && typeof profile.notifications === 'object'
        ? (profile.notifications as Record<string, unknown>)
        : {};
    const pendingEncrypted =
      typeof existingNotifs._pendingTotpSecret === 'string'
        ? existingNotifs._pendingTotpSecret
        : null;

    if (!pendingEncrypted) {
      throw new Error('Please start 2FA setup first to generate a secret.');
    }

    const secret = decryptTotpSecret(pendingEncrypted, getAuthSecret());
    if (!secret || !verifyTotpCode(secret, code)) {
      throw new Error('Invalid 2FA verification code.');
    }

    const { _pendingTotpSecret: _removed, ...rest } = existingNotifs;
    await this.prisma.transaction(async (tx) => {
      await tx.orm.PortalProfile.where({ userId: dbUser.id }).update({
        twoFactorEnabled: true,
        notifications: { ...rest, _totpSecret: pendingEncrypted },
        updatedAt: new Date(),
      });
      await tx.orm.User.where({ id: dbUser.id }).update({
        twoFactorEnabled: true,
      });
    });
  }

  async disableTwoFactor(userUuid: string): Promise<void> {
    const dbUser = await this.prisma.orm.User.where({ uuid: userUuid }).first();
    if (!dbUser) throw new Error('User account not found');

    const profile = await this.prisma.orm.PortalProfile.where({
      userId: dbUser.id,
    }).first();
    const existingNotifs =
      profile?.notifications && typeof profile.notifications === 'object'
        ? (profile.notifications as Record<string, unknown>)
        : {};
    const { _totpSecret: _s, _pendingTotpSecret: _p, ...clean } = existingNotifs;

    await this.prisma.transaction(async (tx) => {
      await tx.orm.PortalProfile.where({ userId: dbUser.id }).update({
        twoFactorEnabled: false,
        notifications: clean as PortalSnapshot['user']['notifications'],
        updatedAt: new Date(),
      });
      await tx.orm.User.where({ id: dbUser.id }).update({
        twoFactorEnabled: false,
      });
    });
  }
}
