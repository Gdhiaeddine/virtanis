import type { UserRole } from '../auth/session.js';

type AdminActionPayload =
  | {
      action: 'customer.create';
      name: string;
      email: string;
      phone: string;
      company: string;
      groupId: string;
    }
  | {
      action: 'customer.toggleStatus';
      customerId: string;
      status: 'Active' | 'Suspended';
    }
  | { action: 'customer.addNote'; customerId: string; note: string }
  | {
      action: 'group.create';
      name: string;
      description: string;
      discountPercent: number;
    }
  | {
      action: 'service.toggleStatus';
      serviceId: string;
      status: 'Active' | 'Suspended';
    }
  | { action: 'domain.toggleLock'; domainId: string }
  | { action: 'domain.renew'; domainId: string }
  | {
      action: 'vps.power';
      vpsId: string;
      command: 'Online' | 'Offline' | 'Restart';
    }
  | {
      action: 'email.toggleStatus';
      emailId: string;
      status: 'Active' | 'Suspended';
    }
  | { action: 'ssl.renew'; sslId: string }
  | { action: 'backup.restore'; backupId: string }
  | { action: 'payment.approve'; verificationId: string; reviewNotes?: string }
  | { action: 'payment.reject'; verificationId: string; reviewNotes?: string }
  | {
      action: 'order.create';
      customerId: string;
      product: string;
      domain: string;
      amountDzd: number;
    }
  | { action: 'order.retryProvision'; orderId: string }
  | { action: 'order.approvePayment'; orderId: string }
  | { action: 'order.rejectPayment'; orderId: string }
  | { action: 'order.startProvisioning'; orderId: string }
  | { action: 'order.completeProvisioning'; orderId: string }
  | { action: 'order.failProvisioning'; orderId: string }
  | { action: 'order.cancel'; orderId: string }
  | { action: 'order.requestRefund'; orderId: string }
  | { action: 'order.processRefund'; orderId: string }
  | { action: 'order.reverseRefund'; orderId: string }
  | { action: 'order.suspend'; orderId: string }
  | { action: 'order.unsuspend'; orderId: string }
  | { action: 'order.expire'; orderId: string }
  | { action: 'order.reconcile'; orderId: string; checkoutId: string }
  | { action: 'refund.create'; orderId: string; checkoutId?: string; amountDzd: number; reason?: string }
  | {
      action: 'invoice.create';
      customerId: string;
      description: string;
      amountDzd: number;
    }
  | { action: 'invoice.markPaid'; invoiceId: string; evidence: string }
  | { action: 'invoice.creditNote'; invoiceId: string; amountDzd: number; reason: string }
  | { action: 'invoice.email'; invoiceId: string }
  | {
      action: 'refund.process';
      refundId: string;
      status: 'Approved' | 'Rejected' | 'Processed';
    }
  | {
      action: 'product.create';
      name: string;
      category:
        'Shared Hosting' | 'Domains' | 'VPS' | 'Email Services' | 'Add-ons';
      sellingPriceDzd: number;
      supplierCostDzd: number;
      /** Estimated operational cost per billing period (DZD). */
      operationalCostDzd: number;
      /** Estimated payment processing fee per order (DZD). */
      paymentProcessingFeeDzd: number;
      billingPeriod: 'year' | 'month';
      providerName: string;
      specsSummary: string;
      description?: string;
      diskGb?: number;
      bandwidthGb?: number;
      websites?: number;
      mailboxes?: number;
      databases?: number;
      subdomains?: number;
      ftpAccounts?: number;
      inodes?: number;
      nodejs?: boolean;
      redis?: boolean;
      ssl?: boolean;
      backups?: boolean;
      popular?: boolean;
      providerPackageName?: string | null;
      promoPriceDzd?: number | null;
      promoStartsAt?: string | null;
      promoEndsAt?: string | null;
      badge?: Record<'en' | 'fr', string>;
      audience?: Record<'en' | 'fr', string>;
      comparisonNote?: Record<'en' | 'fr', string>;
      providerId?: number | string | null;
      enabled?: boolean;
    }
  | {
      action: 'product.update';
      productId: string;
      name?: string;
      category?:
        'Shared Hosting' | 'Domains' | 'VPS' | 'Email Services' | 'Add-ons';
      sellingPriceDzd?: number;
      supplierCostDzd?: number;
      /** Estimated operational cost per billing period (DZD). */
      operationalCostDzd?: number;
      /** Estimated payment processing fee per order (DZD). */
      paymentProcessingFeeDzd?: number;
      billingPeriod?: 'year' | 'month';
      providerName?: string;
      specsSummary?: string;
      description?: string;
      diskGb?: number;
      bandwidthGb?: number;
      websites?: number;
      mailboxes?: number;
      databases?: number;
      subdomains?: number;
      ftpAccounts?: number;
      inodes?: number;
      nodejs?: boolean;
      redis?: boolean;
      ssl?: boolean;
      backups?: boolean;
      popular?: boolean;
      providerPackageName?: string | null;
      promoPriceDzd?: number | null;
      promoStartsAt?: string | null;
      promoEndsAt?: string | null;
      badge?: Record<'en' | 'fr', string>;
      audience?: Record<'en' | 'fr', string>;
      comparisonNote?: Record<'en' | 'fr', string>;
      providerId?: number | string | null;
      enabled?: boolean;
    }
  | { action: 'product.toggle'; productId: string }
  | { action: 'product.archive'; productId: string }
  | { action: 'product.restore'; productId: string }
  | {
      action: 'coupon.create';
      code: string;
      discountType: 'Percentage' | 'Fixed DZD';
      discountValue: number;
      maxUses: number;
    }
  | { action: 'coupon.toggle'; couponId: string }
  | { action: 'coupon.delete'; couponId: string }
  | {
      action: 'provider.create';
      name: string;
      type: string;
      location: string;
      website?: string;
      endpoint: string;
      authMethod: string;
      providerKind?: string;
      maxAccounts?: number | null;
      maxStorageGb?: number | null;
      nameservers?: string[] | string | null;
      acceptingOrders?: boolean;
      apiUsername?: string;
      apiToken?: string;
    }
  | {
      action: 'provider.configure';
      providerId: string;
      name?: string;
      hostname?: string;
      endpoint?: string;
      location?: string;
      website?: string;
      apiUsername?: string;
      apiToken?: string;
      defaultServer?: string | null;
      defaultPackage?: string | null;
      maintenanceMode?: boolean;
      acceptingOrders?: boolean;
      maxAccounts?: number | null;
      maxStorageGb?: number | null;
      nameservers?: string[] | string | null;
      connectionStatus?: string;
      apiStatus?: string;
      capabilities?: Record<string, boolean>;
      providerKind?: string;
    }
  | { action: 'provider.test'; providerId: string }
  | { action: 'provider.discover'; providerId: string }
  | { action: 'provider.package.list'; providerId: string }
  | { action: 'provider.package.sync'; providerId: string }
  | {
      action: 'provider.verifyJetBackup';
      providerId: string;
      accountRef: string;
      enableRestore?: boolean;
      enableDownload?: boolean;
    }
  | {
      action: 'provider.package.create';
      providerId: string;
      name: string;
      diskMb?: number;
      bandwidthMb?: number;
      maxEmail?: number;
      maxDatabases?: number;
      maxFtp?: number;
    }
  | {
      action: 'provider.package.update';
      providerId: string;
      name: string;
      diskMb?: number;
      bandwidthMb?: number;
      maxEmail?: number;
      maxDatabases?: number;
      maxFtp?: number;
    }
  | {
      action: 'hosting.provision';
      providerId?: string;
      subscriptionId?: string;
      domain: string;
      email: string;
      planId?: string;
      packageName?: string;
      username?: string;
      userId?: string;
      fullName?: string;
      password?: string;
    }
  | { action: 'hosting.inspect'; serviceId: string }
  | { action: 'hosting.suspend'; serviceId: string; reason?: string }
  | { action: 'hosting.unsuspend'; serviceId: string }
  | { action: 'hosting.terminate'; serviceId: string; confirm: string }
  | { action: 'hosting.changePackage'; serviceId: string; packageName: string }
  | { action: 'hosting.changePassword'; serviceId: string; password: string }
  | {
      action: 'hosting.domainList';
      serviceId: string;
    }
  | {
      action: 'hosting.domainAdd';
      serviceId: string;
      domain: string;
      documentRoot?: string;
      kind: 'Addon' | 'Subdomain';
    }
  | {
      action: 'hosting.domainRemove';
      serviceId: string;
      domain: string;
      kind: 'Addon' | 'Subdomain';
    }
  | {
      action: 'hosting.domainDocumentRoot';
      serviceId: string;
      domain: string;
      documentRoot: string;
    }
  | { action: 'hosting.syncUsage'; serviceId: string }
  | { action: 'hosting.sslInspect'; serviceId: string; domain?: string }
  | { action: 'hosting.sslEnable'; serviceId: string; domain?: string }
  | {
      action: 'hosting.sslVerify';
      serviceId: string;
      domain?: string;
    }
  | {
      action: 'hosting.dnsList';
      serviceId?: string;
      providerId?: string;
      zone?: string;
    }
  | {
      action: 'hosting.dnsAdd';
      serviceId?: string;
      providerId?: string;
      zone?: string;
      name: string;
      type: string;
      value: string;
      ttl: number;
      priority?: number;
    }
  | {
      action: 'hosting.dnsEdit';
      serviceId?: string;
      providerId?: string;
      zone?: string;
      line: number;
      name: string;
      type: string;
      value: string;
      ttl: number;
      priority?: number;
    }
  | {
      action: 'hosting.dnsRemove';
      serviceId?: string;
      providerId?: string;
      zone?: string;
      line: number;
    }
  | { action: 'hosting.emailList'; serviceId: string }
  | {
      action: 'hosting.emailCreate';
      serviceId: string;
      localPart: string;
      quotaMb?: number;
      password?: string;
    }
  | { action: 'hosting.emailDelete'; serviceId: string; email: string }
  | {
      action: 'hosting.emailPassword';
      serviceId: string;
      email: string;
      password: string;
    }
  | {
      action: 'hosting.emailQuota';
      serviceId: string;
      email: string;
      quotaMb: number;
    }
  | { action: 'hosting.databaseList'; serviceId: string }
  | {
      action: 'hosting.databaseCreate';
      serviceId: string;
      name: string;
      dbUser?: string;
      password?: string;
    }
  | { action: 'hosting.databaseDelete'; serviceId: string; dbName: string; dbUser?: string }
  | {
      action: 'hosting.databasePrivileges';
      serviceId: string;
      dbUser: string;
      dbName: string;
      privileges: string;
    }
  | {
      action: 'hosting.databaseUserCreate';
      serviceId: string;
      dbUser: string;
      dbName: string;
      password: string;
    }
  | {
      action: 'hosting.databaseUserDelete';
      serviceId: string;
      dbUser: string;
      dbName?: string;
    }
  | {
      action: 'hosting.databaseInfo';
      serviceId: string;
      dbName: string;
    }
  | { action: 'hosting.ftpList'; serviceId: string }
  | {
      action: 'hosting.ftpCreate';
      serviceId: string;
      ftpUser: string;
      password?: string;
      homedir?: string;
      quotaMb?: number;
    }
  | { action: 'hosting.ftpDelete'; serviceId: string; ftpUser: string }
  | { action: 'hosting.ftpPassword'; serviceId: string; ftpUser: string; password: string }
  | {
      action: 'hosting.ftpHomedir';
      serviceId: string;
      ftpUser: string;
      homedir: string;
    }
  | {
      action: 'hosting.ftpQuota';
      serviceId: string;
      ftpUser: string;
      quotaMb: number;
    }
  | { action: 'hosting.backupsList'; serviceId: string }
  | {
      action: 'hosting.backupRestore';
      serviceId: string;
      backupId: string;
      scope?: 'full' | 'files' | 'database';
      databaseName?: string;
    }
  | { action: 'hosting.backupDownload'; serviceId: string; backupId: string }
  | {
      action: 'hosting.restoreStatus';
      serviceId: string;
      jobId: string;
    }
  | { action: 'hosting.restoreHistory'; serviceId: string }
  | { action: 'hosting.reconcile' }
  | { action: 'server.toggleMaintenance'; serverId: string }
  | {
      action: 'server.configure';
      serverId: string;
      maxAccounts?: number | null;
      maxStorageGb?: number | null;
      acceptingOrders?: boolean;
    }
  | { action: 'job.retry'; jobId: string }
  | {
      action: 'ticket.reply';
      ticketId: string;
      body: string;
      kind: 'staff' | 'internal_note';
    }
  | {
      action: 'ticket.setStatus';
      ticketId: string;
      status: 'Open' | 'Pending' | 'Answered' | 'Closed';
    }
  | { action: 'kb.create'; title: string; category: string; summary: string }
  | { action: 'task.toggle'; taskId: string }
  | { action: 'task.runNow'; taskId: string }
  | { action: 'automation.sendRenewalReminder'; serviceId: string }
  | { action: 'automation.generateRenewalInvoice'; serviceId: string }
  | { action: 'automation.sendTestTemplate'; templateId: string }
  | { action: 'email.retry'; emailLogId: string }
  | { action: 'email.verifyDns'; domain?: string }
  | { action: 'vps.sync'; vpsId: string }
  | { action: 'vps.delete'; vpsId: string }
  | {
      action: 'staff.create';
      name: string;
      email: string;
      role: UserRole;
      roleLabel: string;
      password?: string;
    }
  | {
      action: 'staff.updateRole';
      staffId: string;
      role: UserRole;
      roleLabel: string;
    }
  | {
      action: 'staff.toggleStatus';
      staffId: string;
      status: 'Active' | 'Suspended';
    }
  | {
      action: 'settings.save';
      companyName: string;
      websiteUrl?: string;
      supportEmail: string;
      businessAddress?: string;
      defaultLanguage?: string;
      currency?: string;
      dateFormat?: string;
      timeZone?: string;
      invoicePrefix?: string;
      gracePeriodDays: number;
      requireAdminMfa?: boolean;
      sessionTimeoutHours?: number;
      maintenanceMode: boolean;
      maintenanceMessage?: string;
      backupSchedule?: string;
      backupRetentionDays?: number;
    };

/**
 * Every admin action may carry a fresh TOTP code for step-up verification
 * on sensitive operations.
 */
export type AdminAction = AdminActionPayload & { totpCode?: string };
