import crypto from 'node:crypto';
import { HttpException, Inject, Injectable } from '@nestjs/common';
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
import type { ActionPayload } from './portal.dto.js';
import {
  addActivity,
  makePortalTicket,
  validateDnsRecordInput,
} from './portal.helpers.js';
import { PortalRepository } from './portal.repository.js';

@Injectable()
export class PortalService {
  constructor(
    private readonly portalRepository: PortalRepository,
    @Inject(DNS_PROVIDER) private readonly dnsProvider: IDnsProvider,
    @Inject(HOSTING_PANEL) private readonly hostingPanel: IHostingPanel,
    @Inject(VPS_HYPERVISOR) private readonly vpsHypervisor: IVpsHypervisor,
    private readonly prisma: PrismaService,
  ) {}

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

  getSnapshot(session: SessionPayload) {
    return this.portalRepository.getSnapshot(
      session.userId,
      session.email,
      session.sessionId,
    );
  }

  async executeAction(session: SessionPayload, body: ActionPayload) {
    try {
      let message = 'Action completed';
      let twoFactorSetup: { secret: string; otpauthUrl: string } | undefined;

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
              return snap;
            }

            case 'dns.update': {
              const rec = snap.dnsRecords.find(
                (r) => r.id === body.recordId && r.userId === session.userId,
              );
              if (!rec) throw new Error('DNS record not found');
              const err = validateDnsRecordInput(body);
              if (err) throw new Error(err);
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
              return snap;
            }

            case 'dns.delete': {
              const rec = snap.dnsRecords.find(
                (r) => r.id === body.recordId && r.userId === session.userId,
              );
              if (!rec) throw new Error('DNS record not found');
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
              const vpsProviderId = await this.getVpsProviderId();
              await this.vpsHypervisor.executePower(
                vpsProviderId,
                server.id,
                body.command,
              );
              if (body.command === 'start') server.powerState = 'Running';
              if (body.command === 'stop') server.powerState = 'Stopped';
              if (body.command === 'restart') server.powerState = 'Running';
              if (body.command === 'reinstall') {
                server.os = body.os || server.os;
                server.powerState = 'Running';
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
              if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.newEmail.trim())) {
                throw new Error('Enter a valid email address');
              }
              message = `Verification link sent to ${body.newEmail.trim().toLowerCase()}`;
              snap.activities = addActivity(
                snap,
                'security',
                'Email change requested',
                body.newEmail.trim().toLowerCase(),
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
