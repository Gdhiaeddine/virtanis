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
      action: 'hosting.createMailbox';
      hostingId: string;
      localPart: string;
      quotaMb: number;
    }
  | { action: 'hosting.deleteMailbox'; mailboxId: string }
  | { action: 'hosting.resetMailboxPassword'; mailboxId: string }
  | {
      action: 'hosting.createDatabase';
      hostingId: string;
      name: string;
      type: 'MySQL 8.0' | 'PostgreSQL 16' | 'Redis 7';
    }
  | { action: 'hosting.deleteDatabase'; databaseId: string }
  | { action: 'hosting.resetFtpPassword'; hostingId: string }
  | { action: 'ssl.enable'; domain: string; hostingId?: string }
  | { action: 'ssl.renew'; sslId: string }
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
      action: 'hosting.sso';
      hostingId: string;
      target: 'panel' | 'webmail' | 'phpmyadmin';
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
