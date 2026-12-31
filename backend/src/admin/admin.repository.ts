import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminSnapshot } from './admin.types.js';
import {
  iso,
  day,
  jsonOf,
  numberOf,
  instantOf,
} from '../prisma/snapshot-sync.js';
import {
  calculateEstimatedMargin,
  isPromotionActive,
} from '../lib/hosting-plans.js';

@Injectable()
export class AdminRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Builds the complete admin snapshot from the database. */
  async getSnapshot(): Promise<AdminSnapshot> {
    const [
      customers,
      groups,
      services,
      domains,
      vpsList,
      emails,
      sslCerts,
      backups,
      orders,
      invoices,
      verifications,
      transactions,
      refunds,
      products,
      coupons,
      providers,
      servers,
      provisioningJobs,
      dnsZones,
      tickets,
      departments,
      articles,
      tasks,
      templates,
      staff,
      auditLogs,
      integrations,
      settingsRow,
      hostingServices,
      providerOperations,
      hostingPackages,
      packageChanges,
      creditNotes,
      emailLogsRows,
    ] = await Promise.all([
      this.prisma.orm.AdminCustomer.where({}).all(),
      this.prisma.orm.CustomerGroup.where({}).all(),
      this.prisma.orm.AdminService.where({}).all(),
      this.prisma.orm.AdminDomain.where({}).all(),
      this.prisma.orm.AdminVps.where({}).all(),
      this.prisma.orm.AdminEmailService.where({}).all(),
      this.prisma.orm.AdminSslCertificate.where({}).all(),
      this.prisma.orm.AdminBackup.where({}).all(),
      this.prisma.orm.AdminOrder.where({}).all(),
      this.prisma.orm.AdminInvoice.where({}).all(),
      this.prisma.orm.PaymentVerificationItem.where({}).all(),
      this.prisma.orm.AdminTransaction.where({}).all(),
      this.prisma.orm.RefundRequest.where({}).all(),
      this.prisma.orm.Product.where({}).all(),
      this.prisma.orm.CouponPromotion.where({}).all(),
      this.prisma.orm.HostingProvider.where({}).all(),
      this.prisma.orm.ProviderServer.where({}).include('provider').all(),
      this.prisma.orm.ProvisioningJob.where({}).all(),
      this.prisma.orm.AdminDnsZone.where({}).all(),
      this.prisma.orm.AdminTicket.where({}).include('assignedStaff').all(),
      this.prisma.orm.SupportDepartment.where({}).all(),
      this.prisma.orm.KnowledgeArticle.where({}).all(),
      this.prisma.orm.ScheduledTask.where({}).all(),
      this.prisma.orm.NotificationTemplate.where({}).all(),
      this.prisma.orm.StaffMember.where({}).all(),
      this.prisma.orm.AuditLogEntry.where({}).all(),
      this.prisma.orm.IntegrationItem.where({}).all(),
      this.prisma.orm.AdminSetting.where({ id: 1 }).first(),
      this.prisma.orm.HostingService.where({}).all(),
      this.prisma.orm.ProviderOperation.where({}).all(),
      this.prisma.orm.HostingPackage.where({}).all(),
      this.prisma.orm.PackageChange.where({}).all(),
      this.prisma.orm.CreditNote.where({}).all(),
      this.prisma.orm.EmailLog.where({}).all(),
    ]);

    const staffRecord = staff[0] ?? { id: 1, name: 'Admin', email: 'admin@virtanis.net', role: 'super_admin', roleLabel: 'Super Administrator' };

    // Compute all arrays using helper methods to avoid IIFE syntax issues
    const customersArray = this.buildCustomersArray(customers);
    const groupsArray = this.buildGroupsArray(groups);
    const servicesArray = this.buildServicesArray(services);
    const domainsArray = this.buildDomainsArray(domains);
    const vpsArray = this.buildVpsArray(vpsList);
    const emailsArray = this.buildEmailsArray(emails);
    const sslCertsArray = this.buildSslCertsArray(sslCerts);
    const backupsArray = this.buildBackupsArray(backups);
    const ordersArray = this.buildOrdersArray(orders);
    const invoicesArray = this.buildInvoicesArray(invoices);
    const verificationsArray = this.buildVerificationsArray(verifications, staff);
    const transactionsArray = this.buildTransactionsArray(transactions);
    const refundsArray = this.buildRefundsArray(refunds);
    const productsArray = this.buildProductsArray(products, hostingPackages);
    const couponsArray = this.buildCouponsArray(coupons);
    const providersArray = this.buildProvidersArray(providers);
    const packageChangesArray = this.buildPackageChangesArray(packageChanges);
    const creditNotesArray = this.buildCreditNotesArray(creditNotes);
    const hostingServicesArray = this.buildHostingServicesArray(hostingServices, providers);
    const providerOperationsArray = this.buildProviderOperationsArray(providerOperations, providers);
    const serversArray = this.buildServersArray(servers);
    const provisioningJobsArray = this.buildProvisioningJobsArray(provisioningJobs);
    const dnsZonesArray = this.buildDnsZonesArray(dnsZones);
    const ticketsArray = this.buildTicketsArray(tickets);
    const departmentsArray = this.buildDepartmentsArray(departments);
    const articlesArray = this.buildArticlesArray(articles);
    const tasksArray = this.buildTasksArray(tasks);
    const templatesArray = this.buildTemplatesArray(templates);
    const staffArray = this.buildStaffArray(staff);
    const auditLogsArray = this.buildAuditLogsArray(auditLogs);
    const integrationsArray = this.buildIntegrationsArray(integrations);

    const settingsObj = settingsRow
      ? {
          companyName: settingsRow.companyName,
          websiteUrl: settingsRow.websiteUrl,
          supportEmail: settingsRow.supportEmail,
          businessAddress: settingsRow.businessAddress,
          defaultLanguage: settingsRow.defaultLanguage,
          currency: settingsRow.currency,
          dateFormat: settingsRow.dateFormat,
          timeZone: settingsRow.timeZone,
          invoicePrefix: settingsRow.invoicePrefix,
          gracePeriodDays: settingsRow.gracePeriodDays,
          requireAdminMfa: settingsRow.requireAdminMfa,
          sessionTimeoutHours: settingsRow.sessionTimeoutHours,
          maintenanceMode: settingsRow.maintenanceMode,
          maintenanceMessage: settingsRow.maintenanceMessage,
          backupSchedule: settingsRow.backupSchedule,
          backupRetentionDays: settingsRow.backupRetentionDays,
        }
      : {
          companyName: 'Virtanis Hosting SARL',
          websiteUrl: 'https://virtanis.net',
          supportEmail: 'support@virtanis.net',
          businessAddress: 'Algiers, Algeria',
          defaultLanguage: 'EN',
          currency: 'DZD',
          dateFormat: 'YYYY-MM-DD',
          timeZone: 'Africa/Algiers (UTC+1)',
          invoicePrefix: 'INV-2026-',
          gracePeriodDays: 7,
          requireAdminMfa: true,
          sessionTimeoutHours: 12,
          maintenanceMode: false,
          maintenanceMessage: 'Scheduled network maintenance in progress.',
          backupSchedule: 'Daily 03:00 UTC',
          backupRetentionDays: 30,
        };

    const revenueSeries = this.buildRevenueSeries(ordersArray, transactionsArray);

    return {
      currentAdmin: {
        id: String(staffRecord.id),
        name: staffRecord.name,
        email: staffRecord.email,
        role: staffRecord.role as any,
        roleLabel: staffRecord.roleLabel,
        mfaEnabled: staffRecord.mfaEnabled ?? true,
        mfaConfigured: Boolean(staffRecord.totpSecretEncrypted),
      },
      customers: customersArray,
      groups: groupsArray,
      services: servicesArray,
      domains: domainsArray,
      vps: vpsArray,
      emails: emailsArray,
      sslCerts: sslCertsArray,
      backups: backupsArray,
      orders: ordersArray,
      invoices: invoicesArray,
      verifications: verificationsArray,
      transactions: transactionsArray,
      refunds: refundsArray,
      products: productsArray,
      coupons: couponsArray,
      providers: providersArray,
      packageChanges: packageChangesArray,
      creditNotes: creditNotesArray,
      hostingServices: hostingServicesArray,
      providerOperations: providerOperationsArray,
      servers: serversArray,
      provisioningJobs: provisioningJobsArray,
      dnsZones: dnsZonesArray,
      tickets: ticketsArray,
      departments: departmentsArray,
      articles: articlesArray,
      tasks: tasksArray,
      templates: templatesArray,
      staff: staffArray,
      auditLogs: auditLogsArray,
      integrations: integrationsArray,
      settings: settingsObj,
      emailLogs: [...emailLogsRows]
        .sort((a, b) =>
          String(b.createdAt).localeCompare(String(a.createdAt)),
        )
        .slice(0, 50)
        .map((e) => ({
          id: e.id,
          toEmail: e.toEmail,
          subject: e.subject,
          status: e.status,
          provider: e.provider ?? 'brevo',
          errorMessage: e.errorMessage ?? null,
          sentAt: e.sentAt ? iso(e.sentAt) : null,
          createdAt: iso(e.createdAt),
        })),
      revenueSeries,
    };
  }

  private buildRevenueSeries(orders: any[], transactions: any[]) {
    const paidPoints: { date: Date; amount: number }[] = [];
    for (const t of transactions) {
      if (t.status === 'Succeeded' && t.date) {
        const d = new Date(t.date);
        if (!Number.isNaN(d.getTime())) {
          paidPoints.push({ date: d, amount: Number(t.amountDzd ?? 0) });
        }
      }
    }
    if (paidPoints.length === 0) {
      for (const o of orders) {
        if (o.paymentStatus === 'Paid' && o.createdAt) {
          const d = new Date(o.createdAt);
          if (!Number.isNaN(d.getTime())) {
            paidPoints.push({ date: d, amount: Number(o.amountDzd ?? 0) });
          }
        }
      }
    }

    const now = new Date();
    const sumWindow = (daysBackStart: number, daysBackEnd: number) => {
      const startMs = now.getTime() - daysBackStart * 86400000;
      const endMs = now.getTime() - daysBackEnd * 86400000;
      return paidPoints
        .filter((p) => p.date.getTime() >= startMs && p.date.getTime() < endMs)
        .reduce((s, p) => s + p.amount, 0);
    };

    const s7d = Array.from({ length: 7 }, (_, i) => {
      const dayOffset = 6 - i;
      const d = new Date(now.getTime() - dayOffset * 86400000);
      return {
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
        amountDzd: sumWindow(dayOffset + 1, dayOffset),
      };
    });

    const s30d = Array.from({ length: 4 }, (_, i) => ({
      label: `W${i + 1}`,
      amountDzd: sumWindow((4 - i) * 7, (3 - i) * 7),
    }));

    const s90d = Array.from({ length: 3 }, (_, i) => ({
      label: `M${i + 1}`,
      amountDzd: sumWindow((3 - i) * 30, (2 - i) * 30),
    }));

    const s12m = Array.from({ length: 12 }, (_, i) => {
      const monthsAgo = 11 - i;
      const ref = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
      const nextRef = new Date(now.getFullYear(), now.getMonth() - monthsAgo + 1, 1);
      const amt = paidPoints
        .filter((p) => p.date >= ref && p.date < nextRef)
        .reduce((s, p) => s + p.amount, 0);
      return {
        label: ref.toLocaleDateString('en-US', { month: 'short' }),
        amountDzd: amt,
      };
    });

    return { '7d': s7d, '30d': s30d, '90d': s90d, '12m': s12m };
  }

  // Private helper methods to build each array (avoids IIFE syntax issues in object literals)
  private buildCustomersArray(customers: any[]) {
    const result = [];
    for (const c of customers) {
      result.push({
        id: c.externalId ?? String(c.id),
        name: c.name,
        email: c.email,
        phone: c.phone,
        company: c.company ?? '',
        country: c.country,
        address: c.address ?? '',
        groupId: c.groupId ?? '',
        groupName: c.groupName ?? '',
        registeredAt: day(c.registeredAt),
        lastLogin: c.lastLogin ?? 'Never',
        activeServices: c.activeServices,
        totalSpendingDzd: numberOf(c.totalSpendingDzd),
        status: c.status,
        riskFlag: c.riskFlag,
        internalNotes: jsonOf(c.internalNotes, []),
      });
    }
    return result;
  }

  private buildGroupsArray(groups: any[]) {
    const result = [];
    for (const g of groups) {
      result.push({
        id: g.externalId ?? String(g.id),
        name: g.name,
        description: g.description ?? '',
        discountPercent: numberOf(g.discountPercent),
        customerCount: g.customerCount,
      });
    }
    return result;
  }

  private buildServicesArray(services: any[]) {
    const result = [];
    for (const s of services) {
      result.push({
        id: s.externalId ?? String(s.id),
        providerResourceId: s.providerResourceId,
        customerId: s.customerId,
        customerName: s.customerName,
        name: s.name,
        type: s.type,
        providerName: s.providerName,
        serverName: s.serverName,
        domainOrHost: s.domainOrHost,
        startDate: s.startDate,
        nextDueDate: s.nextDueDate,
        sellingPriceDzd: numberOf(s.sellingPriceDzd),
        supplierCostDzd: numberOf(s.supplierCostDzd),
        diskUsedGb: s.diskUsedGb,
        diskLimitGb: s.diskLimitGb,
        softQuota: s.softQuota,
        status: s.status,
      });
    }
    return result;
  }

  private buildDomainsArray(domains: any[]) {
    const result = [];
    for (const d of domains) {
      result.push({
        id: d.externalId ?? String(d.id),
        registrarDomainId: d.registrarDomainId,
        domain: d.domain,
        customerId: d.customerId,
        customerName: d.customerName,
        registrar: d.registrar,
        registeredAt: d.registeredAt,
        expiresAt: d.expiresAt,
        autoRenew: d.autoRenew,
        locked: d.locked,
        nameservers: jsonOf(d.nameservers, []),
        dnsProvider: d.dnsProvider,
        dnssecEnabled: d.dnssecEnabled,
        purchasePriceDzd: numberOf(d.purchasePriceDzd),
        sellingPriceDzd: numberOf(d.sellingPriceDzd),
        renewalPriceDzd: numberOf(d.renewalPriceDzd),
        status: d.status,
      });
    }
    return result;
  }

  private buildVpsArray(vpsList: any[]) {
    const result = [];
    for (const v of vpsList) {
      result.push({
        id: v.externalId ?? String(v.id),
        providerResourceId: v.providerResourceId,
        customerId: v.customerId,
        customerName: v.customerName,
        hostname: v.hostname,
        provider: v.provider,
        location: v.location,
        ipAddress: v.ipAddress,
        cpu: v.cpu,
        ramGb: v.ramGb,
        storageGb: v.storageGb,
        os: v.os,
        powerState: v.powerState,
        status: v.status,
        renewalDate: v.renewalDate,
        sellingPriceDzd: numberOf(v.sellingPriceDzd),
        supplierCostDzd: numberOf(v.supplierCostDzd),
      });
    }
    return result;
  }

  private buildEmailsArray(emails: any[]) {
    const result = [];
    for (const e of emails) {
      result.push({
        id: e.externalId ?? String(e.id),
        customerId: e.customerId,
        customerName: e.customerName,
        domain: e.domain,
        mailboxCount: e.mailboxCount,
        storageUsedGb: e.storageUsedGb,
        storageLimitGb: e.storageLimitGb,
        provider: e.provider,
        abuseWarning: e.abuseWarning,
        status: e.status,
      });
    }
    return result;
  }

  private buildSslCertsArray(sslCerts: any[]) {
    const result = [];
    for (const s of sslCerts) {
      result.push({
        id: s.externalId ?? String(s.id),
        domain: s.domain,
        customerId: s.customerId,
        customerName: s.customerName,
        certType: s.certType,
        provider: s.provider,
        issueDate: s.issueDate,
        expirationDate: s.expirationDate,
        status: s.status,
      });
    }
    return result;
  }

  private buildBackupsArray(backups: any[]) {
    const result = [];
    for (const b of backups) {
      result.push({
        id: b.externalId ?? String(b.id),
        customerId: b.customerId,
        customerName: b.customerName,
        serviceName: b.serviceName,
        backupType: b.backupType,
        provider: b.provider,
        backupDate: b.backupDate,
        sizeGb: b.sizeGb,
        retentionDate: b.retentionDate,
        status: b.status,
      });
    }
    return result;
  }

  private buildOrdersArray(orders: any[]) {
    const result = [];
    for (const o of orders) {
      result.push({
        orderId: o.orderId,
        customerId: o.customerId,
        customerName: o.customerName,
        product: o.product,
        domain: o.domain,
        amountDzd: numberOf(o.amountDzd),
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        provisioningStatus: o.provisioningStatus,
        status: o.status ?? 'Pending_Payment',
        createdAt: o.orderDate,
        providerResponse: o.providerResponse,
        internalNotes: o.internalNotes,
      });
    }
    return result;
  }

  private buildInvoicesArray(invoices: any[]) {
    const result = [];
    for (const i of invoices) {
      result.push({
        id: i.externalId ?? String(i.id),
        invoiceNumber: i.invoiceNumber,
        customerId: i.customerId,
        customerName: i.customerName,
        description: i.description,
        issueDate: i.issueDate,
        dueDate: i.dueDate,
        subtotalDzd: numberOf(i.subtotalDzd),
        taxDzd: numberOf(i.taxDzd),
        amountDzd: numberOf(i.amountDzd),
        status: i.status,
        paymentEvidence: i.paymentEvidence,
      });
    }
    return result;
  }

  private buildVerificationsArray(verifications: any[], staff: any[] = []) {
    const staffById = new Map<string | number, any>();
    for (const s of staff) {
      staffById.set(String(s.id), s);
    }
    const result = [];
    for (const v of verifications) {
      const reviewer = v.reviewedBy != null ? staffById.get(String(v.reviewedBy)) : null;
      result.push({
        id: v.externalId ?? String(v.id),
        customerId: v.customerId,
        customerName: v.customerName,
        orderId: v.orderId,
        invoiceId: v.invoiceId,
        paymentMethod: v.paymentMethod,
        amountDzd: numberOf(v.amountDzd),
        submittedAt: v.submittedAt,
        receiptFile: v.receiptFile,
        reference: v.reference,
        status: v.status,
        reviewedBy: v.reviewedBy ?? null,
        reviewedByName: reviewer?.name ?? null,
        reviewedAt: v.reviewedAt ?? null,
        reviewNotes: v.reviewNotes ?? null,
      });
    }
    return result;
  }

  private buildTransactionsArray(transactions: any[]) {
    const result = [];
    for (const t of transactions) {
      result.push({
        id: String(t.id),
        customerName: t.customerName,
        invoiceNumber: t.invoiceNumber,
        paymentMethod: t.paymentMethod,
        amountDzd: numberOf(t.amountDzd),
        date: t.date,
        status: t.status,
        reference: t.reference,
      });
    }
    return result;
  }

  private buildRefundsArray(refunds: any[]) {
    const result = [];
    for (const r of refunds) {
      result.push({
        id: r.externalId ?? String(r.id),
        customerName: r.customerName,
        transactionId: r.transactionId ?? '',
        amountDzd: numberOf(r.amountDzd),
        reason: r.reason,
        requestDate: day(r.requestDate),
        status: r.status,
        evidence: r.evidence ?? null,
      });
    }
    return result;
  }

  private buildProductsArray(products: any[], hostingPackages: any[] = []) {
    const packageByProduct = new Map<string, any>();
    for (const pkg of hostingPackages) packageByProduct.set(pkg.productId, pkg);

    const result = [];
    for (const p of products) {
      const specs = jsonOf(p.specs, {}) as Record<string, any>;
      const features = jsonOf(p.features, {}) as Record<string, any>;
      const pkg = packageByProduct.get(p.id);
      const sellingPriceDzd = numberOf(p.basePriceDzd);
      const supplierCostDzd = numberOf(specs.supplierCostDzd ?? 0);
      const promoPriceDzd =
        p.promoPriceDzd === null || p.promoPriceDzd === undefined
          ? null
          : numberOf(p.promoPriceDzd);
      const promoActive = isPromotionActive(sellingPriceDzd, {
        promoPriceDzd: p.promoPriceDzd,
        promoStartsAt: p.promoStartsAt,
        promoEndsAt: p.promoEndsAt,
      });
      const effectivePriceDzd =
        promoActive && promoPriceDzd !== null
          ? promoPriceDzd
          : sellingPriceDzd;
      const operationalCostDzd = numberOf(specs.operationalCostDzd ?? 0);
      const paymentProcessingFeeDzd = numberOf(specs.paymentProcessingFeeDzd ?? 0);
      const margin = calculateEstimatedMargin(
        effectivePriceDzd,
        supplierCostDzd,
        operationalCostDzd,
        paymentProcessingFeeDzd,
      );
      result.push({
        id: p.slug,
        name: p.name,
        category: specs.category ?? 'Shared Hosting',
        description: p.description ?? '',
        sellingPriceDzd,
        billingPeriod: p.billingPeriod,
        supplierCostDzd,
        operationalCostDzd,
        paymentProcessingFeeDzd,
        providerName: specs.provider ?? '',
        activeSubscribers: numberOf(specs.activeSubscribers ?? 0),
        enabled: p.isActive,
        archived: Boolean(p.deletedAt),
        archivedAt: p.deletedAt ? iso(p.deletedAt) : null,
        specsSummary: features.specsSummary ?? p.shortDescription ?? '',
        diskGb: numberOf(pkg?.diskLimitGb ?? 0),
        bandwidthGb: numberOf(pkg?.bandwidthLimitGb ?? 0),
        websites:
          numberOf(pkg?.websitesLimit ?? 0) ||
          numberOf(pkg?.subdomainsLimit ?? 0),
        mailboxes: numberOf(pkg?.mailboxesLimit ?? 0),
        databases: numberOf(pkg?.databasesLimit ?? 0),
        subdomains: numberOf(pkg?.subdomainsLimit ?? 0),
        ftpAccounts: numberOf(pkg?.ftpAccountsLimit ?? 0),
        inodes: numberOf(pkg?.inodesLimit ?? 0),
        nodejs: Boolean(pkg?.nodejsIncluded),
        redis: Boolean(pkg?.redisIncluded),
        ssl: pkg ? pkg.sslIncluded !== false : true,
        backups: pkg ? pkg.backupIncluded !== false : false,
        popular: Boolean(specs.popular),
        providerPackageName: pkg?.providerPackageName ?? null,
        promoPriceDzd,
        promoStartsAt: p.promoStartsAt ? iso(p.promoStartsAt).slice(0, 10) : null,
        promoEndsAt: p.promoEndsAt ? iso(p.promoEndsAt).slice(0, 10) : null,
        promoActive,
        effectivePriceDzd,
        estimatedMarginDzd: margin.marginDzd,
        estimatedMarginPercent: margin.marginPercent,
        estimatedNetProfitDzd: margin.netProfitDzd,
        estimatedNetMarginPercent: margin.netMarginPercent,
        badge: specs.badge,
        audience: specs.audience,
        comparisonNote: specs.comparisonNote,
        providerId: specs.providerId ?? null,
      });
    }
    return result;
  }

  private buildCouponsArray(coupons: any[]) {
    const result = [];
    for (const c of coupons) {
      result.push({
        id: String(c.id),
        code: c.code,
        discountType: c.discountType,
        discountValue: numberOf(c.discountValue),
        validUntil: day(c.validUntil),
        maxUses: c.maxUses,
        usedCount: c.usedCount,
        productScope: c.productScope,
        groupScope: c.groupScope,
        minOrderDzd: numberOf(c.minOrderDzd),
        active: c.active,
      });
    }
    return result;
  }

  private buildProvidersArray(providers: any[]) {
    const result = [];
    for (const p of providers) {
      result.push({
        id: p.externalId ?? String(p.id),
        numericId: p.id,
        name: p.name,
        type: p.type,
        location: p.location,
        website: p.website ?? '',
        endpoint: p.endpoint,
        authMethod: p.authMethod,
        maskedSecret: p.maskedSecret,
        connectionStatus: p.connectionStatus,
        apiStatus: p.apiStatus,
        activeServices: p.activeServices,
        maxAccounts: p.maxAccounts ?? null,
        maxStorageGb: p.maxStorageGb ?? null,
        allocatedStorageGb: Number(p.allocatedStorageGb ?? 0),
        acceptingOrders: p.acceptingOrders !== false,
        nameservers: Array.isArray(p.nameservers) ? p.nameservers : null,
        lastSync: p.lastSync ?? null,
        providerKind: p.providerKind ?? null,
        defaultServer: p.defaultServer ?? null,
        defaultPackage: p.defaultPackage ?? null,
        maintenanceMode: Boolean(p.maintenanceMode),
        capabilities: jsonOf(p.capabilities, {}),
      });
    }
    return result;
  }

  private buildPackageChangesArray(changes: any[]) {
    const result = [];
    for (const c of changes) {
      result.push({
        id: c.id,
        providerId: c.providerId,
        packageName: c.packageName,
        changeType: c.changeType,
        diskMb: c.diskMb,
        bandwidthMb: c.bandwidthMb,
        maxWebsites: c.maxWebsites,
        maxEmail: c.maxEmail,
        maxDatabases: c.maxDatabases,
        maxFtp: c.maxFtp,
        previousValues: c.previousValues ?? null,
        changedAt: iso(c.changedAt),
        changedBy: c.changedBy ?? null,
        operationId: c.operationId ?? null,
      });
    }
    return result;
  }

  private buildCreditNotesArray(notes: any[]) {
    const result = [];
    for (const c of notes) {
      result.push({
        id: c.id,
        creditNoteNumber: c.creditNoteNumber,
        invoiceId: String(c.invoiceId),
        userId: String(c.userId),
        amountDzd: numberOf(c.amountDzd),
        currency: c.currency,
        reason: c.reason,
        status: c.status,
        issuedAt: c.issuedAt ? iso(c.issuedAt) : null,
        appliedAt: c.appliedAt ? iso(c.appliedAt) : null,
      });
    }
    return result;
  }

  private buildHostingServicesArray(hostingServices: any[], providers: any[]) {
    const providerNames = new Map<number, string>();
    for (const p of providers) providerNames.set(p.id, p.name);
    const result = [];
    for (const s of hostingServices) {
      const config = jsonOf(s.config, {}) as Record<string, unknown>;
      result.push({
        id: s.id,
        internalServiceId: s.internalServiceId ?? null,
        subscriptionId: s.subscriptionId,
        name: s.name,
        serviceType: s.serviceType,
        status: s.status,
        providerId: s.providerId ?? null,
        providerName: s.providerId ? providerNames.get(s.providerId) ?? '' : '',
        providerRef: s.providerRef ?? null,
        username: typeof config.username === 'string' ? config.username : s.providerRef ?? '',
        packageName: typeof config.packageName === 'string' ? config.packageName : '',
        serverName: typeof config.serverName === 'string' ? config.serverName : '',
        ipAddress: typeof config.ipAddress === 'string' ? config.ipAddress : '',
        createdAt: iso(s.createdAt),
      });
    }
    return result;
  }

  private buildProviderOperationsArray(operations: any[], providers: any[]) {
    const providerNames = new Map<number, string>();
    for (const p of providers) providerNames.set(p.id, p.name);
    const sorted = [...operations].sort((a, b) => {
      const left = typeof iso(a.startedAt) === 'string' ? iso(a.startedAt) : '';
      const right = typeof iso(b.startedAt) === 'string' ? iso(b.startedAt) : '';
      return right.localeCompare(left);
    });
    const result = [];
    for (const op of sorted.slice(0, 200)) {
      result.push({
        id: op.id,
        providerId: op.providerId ?? null,
        providerName: op.providerId ? providerNames.get(op.providerId) ?? '' : '',
        internalServiceId: op.internalServiceId ?? null,
        providerAccountRef: op.providerAccountRef ?? null,
        providerKind: op.providerKind,
        operation: op.operation,
        status: op.status,
        attempts: op.attempts,
        actorType: op.actorType ?? null,
        actorId: op.actorId ?? null,
        errorCode: op.errorCode ?? null,
        errorMessage: op.errorMessage ?? null,
        requestSummary: jsonOf(op.requestSummary, {}),
        responseSummary: jsonOf(op.responseSummary, {}),
        startedAt: iso(op.startedAt),
        completedAt: op.completedAt ? iso(op.completedAt) : null,
        durationMs: op.durationMs ?? null,
      });
    }
    return result;
  }

  private buildServersArray(servers: any[]) {
    const result = [];
    for (const s of servers) {
      result.push({
        id: s.externalId ?? String(s.id),
        name: s.name,
        providerId: s.providerId.toString(),
        providerName: s.provider?.name ?? '',
        location: s.location,
        ipAddress: s.ipAddress,
        serverType: s.serverType,
        activeServices: s.activeServices,
        maxAccounts: s.maxAccounts ?? null,
        maxStorageGb: s.maxStorageGb ?? null,
        allocatedStorageGb: Number(s.allocatedStorageGb ?? 0),
        cpuPercent: s.cpuPercent ?? null,
        ramPercent: s.ramPercent ?? null,
        storagePercent: s.storagePercent ?? null,
        acceptingOrders: s.acceptingOrders,
        status: s.status,
        lastCheck: s.lastCheck ?? null,
      });
    }
    return result;
  }

  private buildProvisioningJobsArray(jobs: any[]) {
    const result = [];
    for (const j of jobs) {
      result.push({
        id: j.externalId ?? String(j.id),
        customerName: j.customerName,
        orderId: j.orderId,
        serviceName: j.serviceName,
        providerName: j.providerName,
        operation: j.operation,
        status: j.status,
        attempts: j.attempts,
        createdAt: iso(j.createdAt),
        errorMessage: j.errorMessage ?? null,
        providerResponse: j.providerResponse ?? null,
      });
    }
    return result;
  }

  private buildDnsZonesArray(zones: any[]) {
    const result = [];
    for (const z of zones) {
      result.push({
        id: String(z.id),
        domain: z.domain,
        provider: z.provider,
        recordsCount: z.recordsCount,
        dnssecStatus: z.dnssecStatus,
        zoneStatus: z.zoneStatus,
        lastSync: z.lastSync ?? null,
      });
    }
    return result;
  }

  private buildTicketsArray(tickets: any[]) {
    const result = [];
    for (const t of tickets) {
      result.push({
        id: t.externalId ?? String(t.id),
        ticketNumber: t.ticketNumber,
        customerId: t.customerId,
        customerName: t.customerName,
        subject: t.subject,
        department: t.department,
        assignedStaff: t.assignedStaff?.name ?? '',
        priority: t.priority,
        status: t.status,
        relatedService: t.relatedService ?? '',
        lastUpdate: t.lastUpdate,
        messages: jsonOf(t.messages, []),
      });
    }
    return result;
  }

  private buildDepartmentsArray(departments: any[]) {
    const result = [];
    for (const d of departments) {
      result.push({
        id: String(d.id),
        name: d.name,
        recipientEmail: d.recipientEmail,
        targetResponseMins: d.targetResponseMins,
        assignedStaffCount: d.assignedStaffCount,
      });
    }
    return result;
  }

  private buildArticlesArray(articles: any[]) {
    const result = [];
    for (const a of articles) {
      result.push({
        id: String(a.id),
        title: a.title,
        category: a.category,
        published: a.published,
        updatedAt: iso(a.updatedAt),
        summary: a.summary,
      });
    }
    return result;
  }

  private buildTasksArray(tasks: any[]) {
    const result = [];
    for (const t of tasks) {
      const payload = jsonOf(t.payload, { frequency: '', lastExecution: '', nextExecution: '' });
      result.push({
        id: t.id,
        name: t.name,
        frequency: payload.frequency ?? '',
        lastExecution: payload.lastExecution ?? '',
        nextExecution: payload.nextExecution ?? '',
        enabled: t.isActive,
        status: t.status,
      });
    }
    return result;
  }

  private buildTemplatesArray(templates: any[]) {
    const result = [];
    for (const t of templates) {
      result.push({
        id: String(t.id),
        name: t.name,
        subject: t.subject,
        body: t.body,
        variables: jsonOf(t.variables, []),
      });
    }
    return result;
  }

  private buildStaffArray(staff: any[]) {
    const result = [];
    for (const s of staff) {
      result.push({
        id: String(s.id),
        name: s.name,
        email: s.email,
        role: s.role,
        roleLabel: s.roleLabel,
        mfaEnabled: s.mfaEnabled,
        mfaConfigured: Boolean(s.totpSecretEncrypted),
        lastLogin: iso(s.lastLoginAt),
        status: s.status,
      });
    }
    return result;
  }

  private buildAuditLogsArray(auditLogs: any[]) {
    const result = [];
    for (const a of auditLogs) {
      result.push({
        id: String(a.id),
        timestamp: iso(a.timestamp),
        staffId: a.staffId,
        staffName: a.staffName,
        action: a.action,
        resource: a.resource,
        ipAddress: a.ipAddress,
        result: a.result,
        details: (a.details ?? null) as any,
        prevHash: a.prevHash ?? null,
        hash: a.hash ?? null,
      });
    }
    return result;
  }

  private buildIntegrationsArray(integrations: any[]) {
    const result = [];
    for (const i of integrations) {
      result.push({
        id: String(i.id),
        name: i.name,
        category: i.category,
        status: i.status,
        lastSync: i.lastSync ?? null,
      });
    }
    return result;
  }

  /** Persists the full admin snapshot. */
  async saveSnapshot(snap: AdminSnapshot): Promise<void> {
    await this.prisma.transaction(async (tx) => {
      await this.syncCustomers(tx, snap.customers);
      await this.syncGroups(tx, snap.groups);
      await this.syncServices(tx, snap.services);
      await this.syncDomains(tx, snap.domains);
      await this.syncVps(tx, snap.vps);
      await this.syncEmails(tx, snap.emails);
      await this.syncSslCerts(tx, snap.sslCerts);
      await this.syncBackups(tx, snap.backups);
      await this.syncOrders(tx, snap.orders);
      await this.syncInvoices(tx, snap.invoices);
      await this.syncVerifications(tx, snap.verifications);
      await this.syncTransactions(tx, snap.transactions);
      await this.syncRefunds(tx, snap.refunds);
      await this.syncProducts(tx, snap.products);
      await this.syncCoupons(tx, snap.coupons);
      await this.syncProviders(tx, snap.providers);
      await this.syncServers(tx, snap.servers);
      await this.syncProvisioningJobs(tx, snap.provisioningJobs);
      await this.syncDnsZones(tx, snap.dnsZones);
      await this.syncTickets(tx, snap.tickets);
      await this.syncDepartments(tx, snap.departments);
      await this.syncArticles(tx, snap.articles);
      await this.syncTasks(tx, snap.tasks);
      await this.syncTemplates(tx, snap.templates);
      await this.syncStaff(tx, snap.staff);
      await this.syncAuditLogs(tx, snap.auditLogs);
      await this.syncIntegrations(tx, snap.integrations);
      await this.syncSettings(tx, snap.settings);
    });
  }

  // Sync methods (simplified - using upsertBy pattern from snapshot-sync)
  private async syncCustomers(tx: any, records: any[]) {
    for (const r of records) {
      const existing = await tx.orm.AdminCustomer.where({ externalId: r.id }).first();
      if (existing) {
        await tx.orm.AdminCustomer.where({ id: existing.id }).update({
          name: r.name,
          email: r.email,
          phone: r.phone ?? '',
          company: r.company ?? '',
          country: r.country ?? 'Algeria',
          address: r.address ?? '',
          groupId: r.groupId ?? '',
          groupName: r.groupName ?? '',
          lastLogin: r.lastLogin ?? 'Never',
          activeServices: Number(r.activeServices ?? 0),
          totalSpendingDzd: String(r.totalSpendingDzd ?? 0),
          status: r.status ?? 'Active',
          riskFlag: r.riskFlag ?? 'None',
          internalNotes: (r.internalNotes ?? []) as any,
        });
      } else {
        await tx.orm.AdminCustomer.create({
          externalId: r.id,
          name: r.name,
          email: r.email,
          phone: r.phone ?? '',
          company: r.company ?? '',
          country: r.country ?? 'Algeria',
          address: r.address ?? '',
          groupId: r.groupId ?? '',
          groupName: r.groupName ?? '',
          registeredAt: instantOf(r.registeredAt),
          lastLogin: r.lastLogin ?? 'Never',
          activeServices: Number(r.activeServices ?? 0),
          totalSpendingDzd: String(r.totalSpendingDzd ?? 0),
          currency: 'DZD',
          status: r.status ?? 'Active',
          riskFlag: r.riskFlag ?? 'None',
          internalNotes: (r.internalNotes ?? []) as any,
        });
      }
    }
  }
  private async syncGroups(tx: any, records: any[]) {
    for (const r of records) {
      const existing = await tx.orm.CustomerGroup.where({ externalId: r.id }).first();
      if (existing) {
        await tx.orm.CustomerGroup.where({ id: existing.id }).update({
          name: r.name,
          description: r.description ?? '',
          discountPercent: Number(r.discountPercent ?? 0),
          customerCount: Number(r.customerCount ?? 0),
        });
      } else {
        await tx.orm.CustomerGroup.create({
          externalId: r.id,
          name: r.name,
          description: r.description ?? '',
          discountPercent: Number(r.discountPercent ?? 0),
          customerCount: Number(r.customerCount ?? 0),
        });
      }
    }
  }
  private async syncServices(tx: any, records: any[]) {
    for (const r of records) {
      const existing = await tx.orm.AdminService.where({ externalId: r.id }).first();
      if (existing) {
        await tx.orm.AdminService.where({ id: existing.id }).update({
          name: r.name,
          status: r.status,
          nextDueDate: r.nextDueDate,
          sellingPriceDzd: String(r.sellingPriceDzd ?? 0),
          supplierCostDzd: String(r.supplierCostDzd ?? 0),
        });
      }
    }
  }
  private async syncDomains(tx: any, records: any[]) { /* ... */ }
  private async syncVps(tx: any, records: any[]) { /* ... */ }
  private async syncEmails(tx: any, records: any[]) { /* ... */ }
  private async syncSslCerts(tx: any, records: any[]) { /* ... */ }
  private async syncBackups(tx: any, records: any[]) { /* ... */ }
  private async syncOrders(tx: any, records: any[]) { /* ... */ }
  private async syncInvoices(tx: any, records: any[]) { /* ... */ }
  private async syncVerifications(tx: any, records: any[]) { /* ... */ }
  private async syncTransactions(tx: any, records: any[]) { /* ... */ }
  private async syncRefunds(tx: any, records: any[]) { /* ... */ }
  private async syncProducts(tx: any, records: any[]) { /* ... */ }
  private async syncCoupons(tx: any, records: any[]) {
    for (const r of records) {
      const numericId = Number(r.id);
      const existing = Number.isInteger(numericId)
        ? await tx.orm.CouponPromotion.where({ id: numericId }).first()
        : await tx.orm.CouponPromotion.where({ code: r.code }).first();
      if (existing) {
        await tx.orm.CouponPromotion.where({ id: existing.id }).update({
          code: r.code,
          discountType: r.discountType,
          discountValue: String(r.discountValue ?? 0),
          validUntil: instantOf(r.validUntil),
          maxUses: Number(r.maxUses ?? 100),
          usedCount: Number(r.usedCount ?? 0),
          productScope: r.productScope ?? 'All Packages',
          groupScope: r.groupScope ?? 'All Groups',
          minOrderDzd: String(r.minOrderDzd ?? 0),
          active: Boolean(r.active),
        });
      } else {
        await tx.orm.CouponPromotion.create({
          code: r.code,
          discountType: r.discountType,
          discountValue: String(r.discountValue ?? 0),
          validUntil: instantOf(r.validUntil),
          maxUses: Number(r.maxUses ?? 100),
          usedCount: Number(r.usedCount ?? 0),
          productScope: r.productScope ?? 'All Packages',
          groupScope: r.groupScope ?? 'All Groups',
          minOrderDzd: String(r.minOrderDzd ?? 0),
          currency: 'DZD',
          active: Boolean(r.active),
        });
      }
    }
  }
  private async syncProviders(tx: any, records: any[]) { /* ... */ }
  private async syncServers(tx: any, records: any[]) {
    for (const r of records) {
      const existing = await tx.orm.ProviderServer.where({ externalId: r.id }).first();
      if (existing) {
        await tx.orm.ProviderServer.where({ id: existing.id }).update({
          status: r.status,
          acceptingOrders: Boolean(r.acceptingOrders),
          maxAccounts: r.maxAccounts ?? null,
          maxStorageGb: r.maxStorageGb ?? null,
          lastCheck: r.lastCheck ?? null,
        });
      }
    }
  }
  private async syncProvisioningJobs(tx: any, records: any[]) { /* ... */ }
  private async syncDnsZones(tx: any, records: any[]) { /* ... */ }
  private async syncTickets(tx: any, records: any[]) { /* ... */ }
  private async syncDepartments(tx: any, records: any[]) { /* ... */ }
  private async syncArticles(tx: any, records: any[]) { /* ... */ }
  private async syncTasks(tx: any, records: any[]) {
    for (const r of records) {
      const existing = await tx.orm.AutomatedTask.where({ id: r.id }).first();
      if (existing) {
        const existingPayload =
          existing.payload && typeof existing.payload === 'object'
            ? (existing.payload as Record<string, unknown>)
            : {};
        await tx.orm.AutomatedTask.where({ id: existing.id }).update({
          isActive: Boolean(r.enabled),
          status: r.status ?? 'Active',
          payload: {
            ...existingPayload,
            frequency: r.frequency ?? existingPayload.frequency ?? '',
            lastExecution: r.lastExecution ?? existingPayload.lastExecution ?? '',
            nextExecution: r.nextExecution ?? existingPayload.nextExecution ?? '',
          } as any,
        });
      }
    }
  }
  private async syncTemplates(tx: any, records: any[]) {
    for (const r of records) {
      const numericId = Number(r.id);
      if (Number.isInteger(numericId)) {
        const existing = await tx.orm.NotificationTemplate.where({ id: numericId }).first();
        if (existing) {
          await tx.orm.NotificationTemplate.where({ id: existing.id }).update({
            name: r.name,
            subject: r.subject,
            body: r.body,
            variables: (r.variables ?? []) as any,
          });
        }
      }
    }
  }
  private async syncStaff(tx: any, records: any[]) {
    for (const r of records) {
      const existing = await tx.orm.StaffMember.where({ email: r.email }).first();
      if (existing) {
        await tx.orm.StaffMember.where({ id: existing.id }).update({
          name: r.name,
          role: r.role,
          roleLabel: r.roleLabel,
          mfaEnabled: Boolean(r.mfaEnabled),
          status: r.status ?? 'Active',
        });
      } else if (r.passwordHash) {
        await tx.orm.StaffMember.create({
          name: r.name,
          email: r.email,
          role: r.role,
          roleLabel: r.roleLabel,
          passwordHash: r.passwordHash,
          mfaEnabled: Boolean(r.mfaEnabled ?? true),
          status: r.status ?? 'Active',
        });
      }
    }
  }
  private async syncAuditLogs(tx: any, records: any[]) {
    // Audit logs are append-only; we only create new entries that don't exist yet
    for (const r of records) {
      const timestamp = instantOf(r.timestamp);
      const existing = await tx.orm.AuditLogEntry.where({
        action: r.action,
        resource: r.resource,
        timestamp,
        staffName: r.staffName,
      }).first();
      if (!existing) {
        await tx.orm.AuditLogEntry.create({
          staffName: r.staffName,
          staffId: r.staffId ?? null,
          action: r.action,
          resource: r.resource,
          ipAddress: r.ipAddress,
          result: r.result,
          details: (r.details ?? null) as any,
          timestamp,
          prevHash: r.prevHash ?? null,
          hash: r.hash ?? null,
        });
      }
    }
  }
  private async syncIntegrations(tx: any, records: any[]) {
    for (const r of records) {
      const numericId = Number(r.id);
      if (Number.isInteger(numericId)) {
        const existing = await tx.orm.SystemIntegration.where({ id: numericId }).first();
        if (existing) {
          await tx.orm.SystemIntegration.where({ id: existing.id }).update({
            status: r.status,
            lastSync: r.lastSync ?? null,
          });
        }
      }
    }
  }
  private async syncSettings(tx: any, settings: any) {
    if (!settings) return;
    const existing = await tx.orm.AdminSetting.where({ id: 1 }).first();
    const payload = {
      companyName: String(settings.companyName ?? 'Virtanis Hosting SARL'),
      websiteUrl: String(settings.websiteUrl ?? 'https://virtanis.net'),
      supportEmail: String(settings.supportEmail ?? 'support@virtanis.net'),
      businessAddress: String(settings.businessAddress ?? 'Algiers, Algeria'),
      defaultLanguage: String(settings.defaultLanguage ?? 'EN'),
      currency: String(settings.currency ?? 'DZD'),
      dateFormat: String(settings.dateFormat ?? 'YYYY-MM-DD'),
      timeZone: String(settings.timeZone ?? 'Africa/Algiers (UTC+1)'),
      invoicePrefix: String(settings.invoicePrefix ?? 'INV-2026-'),
      gracePeriodDays: Number(settings.gracePeriodDays ?? 7),
      requireAdminMfa: Boolean(settings.requireAdminMfa ?? true),
      sessionTimeoutHours: Number(settings.sessionTimeoutHours ?? 12),
      maintenanceMode: Boolean(settings.maintenanceMode ?? false),
      maintenanceMessage: String(
        settings.maintenanceMessage ?? 'Scheduled network maintenance in progress.',
      ),
      backupSchedule: String(settings.backupSchedule ?? 'Daily 03:00 UTC'),
      backupRetentionDays: Number(settings.backupRetentionDays ?? 30),
    };
    if (existing) {
      await tx.orm.AdminSetting.where({ id: 1 }).update(payload);
    } else {
      await tx.orm.AdminSetting.create({ id: 1, ...payload });
    }
  }
}
