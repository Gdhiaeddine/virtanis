import type {
  DnsRecordType,
  TicketDepartment,
  TicketPriority,
} from './portal.types.js';

/** POST /api/portal/action request body — one discriminated union. */
export type ActionPayload =
  | { action: 'domain.toggleAutoRenew'; domainId: string }
  | { action: 'domain.toggleLock'; domainId: string }
  | { action: 'domain.renew'; domainId: string }
  | {
      action: 'domain.updateNameservers';
      domainId: string;
      usingVirtanisNs: boolean;
      nameservers: string[];
    }
  | {
      action: 'domain.updateContacts';
      domainId: string;
      contacts: {
        registrantName: string;
        registrantEmail: string;
        registrantPhone: string;
        organization: string;
        adminEmail: string;
        techEmail: string;
      };
    }
  | {
      action: 'domain.transferIn';
      domain: string;
      authCode: string;
      registrantName: string;
      registrantEmail: string;
    }
  | {
      action: 'domain.transferOut';
      domainId: string;
      reason?: string;
    }
  | {
      action: 'dns.add';
      domainId: string;
      type: DnsRecordType;
      name: string;
      value: string;
      ttl: number;
      priority?: number;
    }
  | {
      action: 'dns.update';
      recordId: string;
      type: DnsRecordType;
      name: string;
      value: string;
      ttl: number;
      priority?: number;
    }
  | { action: 'dns.delete'; recordId: string }
  | {
      action: 'hosting.addWebsite';
      hostingId: string;
      domain: string;
      kind: 'Addon' | 'Subdomain';
    }
  | {
      action: 'hosting.domainList';
      hostingId: string;
    }
  | {
      action: 'hosting.domainAdd';
      hostingId: string;
      domain: string;
      kind: 'Addon' | 'Subdomain';
      documentRoot?: string;
    }
  | {
      action: 'hosting.domainRemove';
      hostingId: string;
      domain: string;
      kind: 'Addon' | 'Subdomain';
    }
  | {
      action: 'hosting.domainDocumentRoot';
      hostingId: string;
      domain: string;
      documentRoot: string;
    }
  | {
      action: 'hosting.createMailbox';
      hostingId: string;
      localPart: string;
      quotaMb: number;
    }
  | { action: 'hosting.deleteMailbox'; mailboxId: string }
  | { action: 'hosting.resetMailboxPassword'; mailboxId: string }
  | {
      action: 'hosting.emailPassword';
      hostingId: string;
      email: string;
      password: string;
    }
  | {
      action: 'hosting.emailQuota';
      hostingId: string;
      email: string;
      quotaMb: number;
    }
  | {
      action: 'hosting.createDatabase';
      hostingId: string;
      name: string;
      type: 'MySQL 8.0' | 'PostgreSQL 16' | 'Redis 7';
    }
  | { action: 'hosting.deleteDatabase'; databaseId: string }
  | {
      action: 'hosting.databaseInfo';
      hostingId: string;
      dbName: string;
    }
  | {
      action: 'hosting.databaseUserCreate';
      hostingId: string;
      dbUser: string;
      dbName?: string;
      password: string;
    }
  | {
      action: 'hosting.databaseUserDelete';
      hostingId: string;
      dbUser: string;
      dbName?: string;
    }
  | { action: 'hosting.resetFtpPassword'; hostingId: string }
  | {
      action: 'hosting.requestUpgrade';
      hostingId: string;
      targetPlanId: string;
      notes?: string;
    }
  | {
      action: 'hosting.requestCancellation';
      hostingId: string;
      reason: string;
    }
  | {
      action: 'hosting.ftpHomedir';
      hostingId: string;
      ftpUser: string;
      homedir: string;
    }
  | {
      action: 'hosting.ftpQuota';
      hostingId: string;
      ftpUser: string;
      quotaMb: number;
    }
  | { action: 'ssl.enable'; domain: string; hostingId?: string }
  | { action: 'ssl.renew'; sslId: string }
  | { action: 'hosting.sslVerify'; hostingId: string; domain?: string }
  | { action: 'backup.restore'; backupId: string }
  | { action: 'hosting.usage'; hostingId: string }
  | { action: 'hosting.sslStatus'; hostingId: string; domain?: string }
  | { action: 'hosting.sslEnable'; hostingId: string; domain?: string }
  | {
      action: 'hosting.sslInstall';
      hostingId: string;
      domain: string;
      cert: string;
      key: string;
      cabundle?: string;
    }
  | { action: 'hosting.backupsList'; hostingId: string }
  | {
      action: 'hosting.backupRestore';
      hostingId: string;
      backupId: string;
      scope?: 'full' | 'files' | 'database';
      databaseName?: string;
    }
  | { action: 'hosting.backupDownload'; hostingId: string; backupId: string }
  | {
      action: 'hosting.restoreStatus';
      hostingId: string;
      jobId: string;
    }
  | { action: 'hosting.restoreHistory'; hostingId: string }
  | {
      action: 'hosting.sso';
      hostingId: string;
      target: 'panel' | 'webmail' | 'phpmyadmin';
      app?: string;
    }
  | { action: 'hosting.history'; hostingId: string }
  | {
      action: 'vps.power';
      vpsId: string;
      command: 'start' | 'stop' | 'restart' | 'reinstall';
      os?: string;
    }
  | { action: 'vps.resetRootPassword'; vpsId: string }
  | { action: 'vps.updateRdns'; vpsId: string; reverseDns: string }
  | {
      action: 'invoice.pay';
      invoiceId: string;
      method: 'CIB' | 'Edahabia' | 'Bank Transfer' | 'BaridiMob';
      reference?: string;
    }
  | {
      action: 'ticket.create';
      subject: string;
      department: TicketDepartment;
      relatedService?: string;
      priority: TicketPriority;
      message: string;
      attachmentName?: string;
    }
  | {
      action: 'ticket.reply';
      ticketId: string;
      message: string;
      attachmentName?: string;
    }
  | { action: 'ticket.close'; ticketId: string }
  | {
      action: 'settings.updateProfile';
      fullName: string;
      phone: string;
      companyName: string;
      address: string;
      country: string;
      city: string;
      postalCode: string;
      nifOrTaxId: string;
    }
  | { action: 'settings.requestEmailChange'; newEmail: string }
  | {
      action: 'settings.changePassword';
      currentPassword: string;
      newPassword: string;
    }
  | { action: 'notification.markRead'; notificationId: string }
  | { action: 'notification.markUnread'; notificationId: string }
  | { action: 'notification.markAllRead' }
  | { action: 'vps.console'; vpsId: string }
  | { action: 'vps.sync'; vpsId: string }
  | { action: 'settings.setup2fa' }
  | { action: 'settings.toggle2fa'; enabled: boolean; code?: string }
  | { action: 'settings.revokeSession'; sessionId: string }
  | {
      action: 'settings.updateNotifications';
      notifications: {
        domainExpiration: { email: boolean; dashboard: boolean };
        hostingRenewal: { email: boolean; dashboard: boolean };
        vpsRenewal: { email: boolean; dashboard: boolean };
        backupNotifications: { email: boolean; dashboard: boolean };
        ticketUpdates: { email: boolean; dashboard: boolean };
      };
    };
