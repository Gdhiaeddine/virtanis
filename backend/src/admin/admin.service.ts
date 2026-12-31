import crypto from 'node:crypto';
import { Temporal } from 'temporal-polyfill';
import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Optional,
} from '@nestjs/common';
import { VPS_HYPERVISOR } from '../lib/providers/providers.module.js';
import type { IVpsHypervisor } from '../lib/providers/vps-hypervisor.interface.js';
import {
  ROLE_LABELS,
  STAFF_ROLES,
  roleAtLeast,
} from '@virtanis/shared/rbac';
import {
  getAuthSecret,
  hashPassword,
  type SessionPayload,
} from '../auth/session.js';
import { decryptTotpSecret, verifyTotpCode } from '../auth/totp.js';
import { CatalogService } from '../catalog/catalog.service.js';
import {
  sendInvoiceEmail,
  sendPaymentDecisionEmail,
  sendPaymentReceiptEmail,
  sendTicketNotificationEmail,
  sendBilingualTemplateEmail,
} from '../lib/mailer.js';
import { verifyEmailDnsRecords } from '../lib/email-dns.js';
import { formatErrorForLog } from '../common/log-sanitizer.js';
import {
  ProvisioningEnqueuer,
  provisioningInputFromOrder,
  type ProvisioningEnqueueInput,
} from '../provision/provisioning-enqueuer.service.js';
import { QueueProducerService } from '../queue/queue.producers.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { pickOrm } from '../prisma/orm.js';
import {
  appendAudit,
  canPerformAdminAction,
  requiresMfaForAction,
} from './admin.helpers.js';
import {
  executeOrderTransition,
  ORDER_STATUS_LABELS,
  type OrderStatus,
} from '../lib/order-state-machine.js';
import {
  getChargilyCheckout,
  refundChargilyCheckout,
  mapChargilyStatusToOrderStatus,
} from '../lib/chargily-client.js';
import { generateInvoicePdf } from '../lib/invoice-pdf.service.js';
import { AdminRepository } from './admin.repository.js';
import { HostingAdminService } from './hosting-admin.service.js';
import { WebhooksService } from '../webhooks/webhooks.service.js';
import { ProvisioningAdminService } from '../provision/provisioning-admin.service.js';
import type { AdminAction } from './admin.dto.js';

/**
 * Phase 4 provider/hosting actions are orchestrated by HostingAdminService.
 * They are intercepted before the legacy snapshot switch so every call goes
 * through the provider adapter layer, encrypted credentials and operation log.
 */
const PHASE4_ADMIN_ACTIONS: ReadonlySet<string> = new Set([
  'provider.configure',
  'provider.test',
  'provider.discover',
  'provider.verifyJetBackup',
  'provider.package.create',
  'provider.package.update',
  'provider.package.list',
  'provider.package.sync',
  'hosting.provision',
  'hosting.inspect',
  'hosting.suspend',
  'hosting.unsuspend',
  'hosting.terminate',
  'hosting.changePackage',
  'hosting.changePassword',
  'hosting.syncUsage',
  'hosting.sslInspect',
  'hosting.sslEnable',
  'hosting.dnsList',
  'hosting.dnsAdd',
  'hosting.dnsEdit',
  'hosting.dnsRemove',
  'hosting.emailList',
  'hosting.emailCreate',
  'hosting.emailDelete',
  'hosting.databaseList',
  'hosting.databaseCreate',
  'hosting.databaseDelete',
  'hosting.databasePrivileges',
  'hosting.ftpList',
  'hosting.ftpCreate',
  'hosting.ftpDelete',
  'hosting.ftpPassword',
  'hosting.ftpHomedir',
  'hosting.ftpQuota',
  'hosting.domainList',
  'hosting.domainAdd',
  'hosting.domainRemove',
  'hosting.domainDocumentRoot',
  'hosting.emailPassword',
  'hosting.emailQuota',
  'hosting.databaseUserCreate',
  'hosting.databaseUserDelete',
  'hosting.databaseInfo',
  'hosting.sslVerify',
  'hosting.restoreStatus',
  'hosting.restoreHistory',
  'hosting.backupsList',
  'hosting.backupRestore',
  'hosting.backupDownload',
  'hosting.reconcile',
]);

/**
 * Product catalog actions persist directly to Product / HostingPackage rows
 * through CatalogService instead of mutating the legacy in-memory snapshot.
 */
const PRODUCT_ADMIN_ACTIONS: ReadonlySet<string> = new Set([
  'product.create',
  'product.update',
  'product.toggle',
  'product.archive',
  'product.restore',
]);

@Injectable()
export class AdminService {
  constructor(
    private readonly adminRepository: AdminRepository,
    private readonly provisioningEnqueuer: ProvisioningEnqueuer,
    private readonly prisma: PrismaService,
    @Optional() private readonly hostingAdmin?: HostingAdminService,
    @Optional() private readonly catalog?: CatalogService,
    @Optional() private readonly webhooks?: WebhooksService,
    @Optional() private readonly provisioningAdmin?: ProvisioningAdminService,
    @Optional() private readonly queueProducer?: QueueProducerService,
    @Optional() @Inject(VPS_HYPERVISOR) private readonly vpsHypervisor?: IVpsHypervisor,
  ) {}

  async getSnapshot(session: SessionPayload) {
    const snapshot = await this.adminRepository.getSnapshot();
    const activeStaff = snapshot.staff.find(
      (s) => s.email.toLowerCase() === session.email.toLowerCase(),
    );

    return {
      ...snapshot,
      currentAdmin: activeStaff
        ? {
            id: activeStaff.id,
            name: activeStaff.name,
            email: activeStaff.email,
            role: activeStaff.role,
            roleLabel: activeStaff.roleLabel,
            mfaEnabled: activeStaff.mfaEnabled,
            mfaConfigured: activeStaff.mfaConfigured,
          }
        : snapshot.currentAdmin,
    };
  }

  private async executeProductAdminAction(
    body: AdminAction,
    context: { staffId: number; actor: string; ipAddress: string },
  ): Promise<{ message: string; data?: unknown }> {
    const svc = this.catalog;
    if (!svc) {
      throw new Error('Catalog integration is not available.');
    }
    const raw = body as unknown as Record<string, unknown>;
    const changedBy = String(context.staffId);
    switch (body.action) {
      case 'product.create':
        return svc.createProduct({ ...raw, changedBy });
      case 'product.update':
        return svc.updateProduct(body.productId, {
          ...raw,
          changedBy,
        });
      case 'product.toggle':
        return svc.toggleProduct(body.productId);
      case 'product.archive':
        return svc.archiveProduct(body.productId, {
          actorId: context.staffId,
        });
      case 'product.restore':
        return svc.restoreProduct(body.productId);
      default:
        throw new Error('Unsupported catalog action.');
    }
  }

  private async executeHostingAdminAction(
    body: AdminAction,
    context: { staffId: number; actor: string; ipAddress: string },
  ): Promise<{ message: string; data?: unknown }> {
    const svc = this.hostingAdmin;
    if (!svc) {
      throw new Error('Provider integration is not available.');
    }
    const raw = body as unknown as Record<string, unknown>;
    switch (body.action) {
      case 'provider.configure':
        return svc.configureProvider(raw, context);
      case 'provider.test':
        return svc.testProvider(body.providerId, context);
      case 'provider.discover':
        return svc.discoverAccounts(body.providerId, context);
      case 'provider.verifyJetBackup':
        return svc.verifyJetBackup(raw, context);
      case 'provider.package.create':
        return svc.createPackage(raw, context);
      case 'provider.package.update':
        return svc.updatePackage(raw, context);
      case 'provider.package.list':
        return svc.listPackages(raw, context);
      case 'provider.package.sync':
        return svc.syncPackages(raw, context);
      case 'hosting.provision':
        return svc.provisionAccount(raw, context);
      case 'hosting.inspect':
        return svc.inspectAccount(body.serviceId, context);
      case 'hosting.suspend':
        return svc.suspendAccount(raw, context);
      case 'hosting.unsuspend':
        return svc.unsuspendAccount(body.serviceId, context);
      case 'hosting.terminate':
        return svc.terminateAccount(raw, context);
      case 'hosting.changePackage':
        return svc.changePackage(raw, context);
      case 'hosting.changePassword':
        return svc.changePassword(raw, context);
      case 'hosting.syncUsage':
        return svc.syncUsage(body.serviceId, context);
      case 'hosting.sslInspect':
        return svc.sslInspect(raw, context);
      case 'hosting.sslEnable':
        return svc.sslEnable(raw, context);
      case 'hosting.dnsList':
        return svc.dnsList(raw, context);
      case 'hosting.dnsAdd':
        return svc.dnsAdd(raw, context);
      case 'hosting.dnsEdit':
        return svc.dnsEdit(raw, context);
      case 'hosting.dnsRemove':
        return svc.dnsRemove(raw, context);
      case 'hosting.emailList':
        return svc.emailList(raw, context);
      case 'hosting.emailCreate':
        return svc.emailCreate(raw, context);
      case 'hosting.emailDelete':
        return svc.emailDelete(raw, context);
      case 'hosting.databaseList':
        return svc.databaseList(raw, context);
      case 'hosting.databaseCreate':
        return svc.databaseCreate(raw, context);
      case 'hosting.databaseDelete':
        return svc.databaseDelete(raw, context);
      case 'hosting.databasePrivileges':
        return svc.databasePrivileges(raw, context);
      case 'hosting.ftpList':
        return svc.ftpList(raw, context);
      case 'hosting.ftpCreate':
        return svc.ftpCreate(raw, context);
      case 'hosting.ftpDelete':
        return svc.ftpDelete(raw, context);
      case 'hosting.ftpPassword':
        return svc.ftpPassword(raw, context);
      case 'hosting.ftpHomedir':
        return svc.ftpHomedir(raw, context);
      case 'hosting.ftpQuota':
        return svc.ftpQuota(raw, context);
      case 'hosting.domainList':
        return svc.domainList(raw, context);
      case 'hosting.domainAdd':
        return svc.domainAdd(raw, context);
      case 'hosting.domainRemove':
        return svc.domainRemove(raw, context);
      case 'hosting.domainDocumentRoot':
        return svc.domainDocumentRoot(raw, context);
      case 'hosting.emailPassword':
        return svc.emailPassword(raw, context);
      case 'hosting.emailQuota':
        return svc.emailQuota(raw, context);
      case 'hosting.databaseUserCreate':
        return svc.databaseUserCreate(raw, context);
      case 'hosting.databaseUserDelete':
        return svc.databaseUserDelete(raw, context);
      case 'hosting.databaseInfo':
        return svc.databaseInfo(raw, context);
      case 'hosting.sslVerify':
        return svc.sslVerify(raw, context);
      case 'hosting.restoreStatus':
        return svc.restoreStatus(raw, context);
      case 'hosting.restoreHistory':
        return svc.restoreHistory(raw, context);
      case 'hosting.backupsList':
        return svc.listBackups(raw, context);
      case 'hosting.backupRestore':
        return svc.restoreBackup(raw, context);
      case 'hosting.backupDownload':
        return svc.downloadBackup(raw, context);
      case 'hosting.reconcile':
        return svc.reconcileOperations(raw, context);
      default:
        throw new Error('Unsupported provider action.');
    }
  }

  /**
   * Persists a manual payment approval/retry in the database as one
   * transaction: the order becomes `Paid` (the worker's precondition), the
   * verification/payment evidence is updated, and the provisioning outbox row
   * is created or re-armed. The queue dispatch happens only after commit so the
   * worker can never observe an order that is not yet `Paid`.
   */
  private async persistManualProvisioningTrigger(options: {
    orderId: string;
    fallback: ProvisioningEnqueueInput;
    verificationId?: string;
  }): Promise<void> {
    const enqueuer = this.provisioningEnqueuer;
    if (!enqueuer || typeof enqueuer.prepareInTransaction !== 'function') {
      throw new Error('Provisioning enqueue service is not available.');
    }

    const prepared = await this.prisma.db.transaction(async (rawTx) => {
      const tx = { orm: pickOrm(rawTx.orm) };
      const order = await tx.orm.Order.where({
        orderId: options.orderId,
      }).first();
      if (!order) {
        throw new Error(`Order ${options.orderId} not found in database.`);
      }
      if (order.status !== 'Paid' && order.status !== 'Active') {
        await tx.orm.Order.where({ id: order.id }).update({
          status: 'Paid',
          updatedAt: new Date(),
        });
      }

      if (options.verificationId) {
        const verification =
          (await tx.orm.PaymentVerificationItem.where({
            externalId: options.verificationId,
          }).first()) ??
          (await tx.orm.PaymentVerificationItem.where({
            id: Number(options.verificationId) || -1,
          }).first());
        if (verification) {
          await tx.orm.PaymentVerificationItem.where({
            id: verification.id,
          }).update({
            status: 'Approved',
            updatedAt: new Date(),
          });
        }
        const payments = await tx.orm.Payment.where({
          orderId: order.id,
        }).all();
        for (const payment of payments) {
          if (payment.status === 'Pending') {
            await tx.orm.Payment.where({ id: payment.id }).update({
              status: 'Succeeded',
              paidAt: Temporal.Now.instant(),
              updatedAt: new Date(),
            });
          }
        }
      }

      return enqueuer.prepareInTransaction(
        tx,
        provisioningInputFromOrder(order, options.fallback),
      );
    });

    await enqueuer.enqueuePrepared(prepared);
  }

  async executeAction(
    session: SessionPayload,
    body: AdminAction,
    ipAddress: string,
  ) {
    const snap = await this.adminRepository.getSnapshot();
    const staffRecord = snap.staff.find(
      (s) => s.email.toLowerCase() === session.email.toLowerCase(),
    );
    const actor = staffRecord?.name ?? session.email;
    const staffId = staffRecord ? Number(staffRecord.id) : Number(session.userId);

    if (!canPerformAdminAction(session.role, body.action)) {
      snap.auditLogs = appendAudit(
        snap,
        staffId,
        actor,
        body.action,
        'RBAC Check',
        ipAddress,
        'Denied',
      );
      await this.adminRepository.saveSnapshot(snap);
      throw new ForbiddenException(
        'Insufficient role permissions for this operation.',
      );
    }

    // Sensitive operations require a fresh TOTP step-up proof from the acting
    // staff member. This is enforced server-side so UI bypasses cannot skip it.
    const mfaRequiredSetting = snap.settings?.requireAdminMfa !== false;
    if (requiresMfaForAction(body.action) && mfaRequiredSetting) {
      const dbStaffId = Number(session.userId);
      const staff = Number.isFinite(dbStaffId)
        ? await this.prisma.orm.StaffMember.where({ id: dbStaffId }).first()
        : await this.prisma.orm.StaffMember.where({
            email: session.email.toLowerCase(),
          }).first();

      if (!staff || !staff.totpSecretEncrypted) {
        snap.auditLogs = appendAudit(
          snap,
          staffId,
          actor,
          body.action,
          'MFA Step-Up',
          ipAddress,
          'Denied',
          { reason: 'mfa_not_configured' },
        );
        await this.adminRepository.saveSnapshot(snap);
        throw new HttpException(
          {
            error: 'mfa_setup_required',
            code: 'mfa_setup_required',
            message:
              'Multi-factor authentication must be configured before performing this sensitive operation.',
            requiresMfaSetup: true,
          },
          HttpStatus.FORBIDDEN,
        );
      }

      const totpCode =
        typeof body.totpCode === 'string' ? body.totpCode.trim() : '';
      if (!totpCode) {
        snap.auditLogs = appendAudit(
          snap,
          staffId,
          actor,
          body.action,
          'MFA Step-Up',
          ipAddress,
          'Denied',
          { reason: 'mfa_code_missing' },
        );
        await this.adminRepository.saveSnapshot(snap);
        throw new HttpException(
          {
            error: 'mfa_required',
            code: 'mfa_required',
            message:
              'This sensitive operation requires a fresh multi-factor authentication code.',
            requiresMfa: true,
          },
          HttpStatus.FORBIDDEN,
        );
      }

      const secret = decryptTotpSecret(
        staff.totpSecretEncrypted,
        getAuthSecret(),
      );
      if (!secret || !verifyTotpCode(secret, totpCode)) {
        snap.auditLogs = appendAudit(
          snap,
          staffId,
          actor,
          body.action,
          'MFA Step-Up',
          ipAddress,
          'Denied',
          { reason: 'mfa_code_invalid' },
        );
        await this.adminRepository.saveSnapshot(snap);
        throw new HttpException(
          {
            error: 'invalid_mfa_code',
            code: 'invalid_mfa_code',
            message: 'Invalid or expired multi-factor authentication code.',
            requiresMfa: true,
          },
          HttpStatus.FORBIDDEN,
        );
      }

      // Successful MFA verification for sensitive action
      snap.auditLogs = appendAudit(
        snap,
        staffId,
        actor,
        body.action,
        'MFA Step-Up',
        ipAddress,
        'Success',
        { mfaVerified: true },
      );
    }

    try {
      if (PRODUCT_ADMIN_ACTIONS.has(body.action)) {
        const outcome = await this.executeProductAdminAction(body, {
          staffId,
          actor,
          ipAddress,
        });
        snap.auditLogs = appendAudit(
          snap,
          staffId,
          actor,
          body.action,
          'Product Catalog',
          ipAddress,
          'Success',
          {
            productId:
              'productId' in body && typeof body.productId === 'string'
                ? body.productId
                : undefined,
            name:
              'name' in body && typeof body.name === 'string'
                ? body.name
                : undefined,
          },
        );
        await this.adminRepository.saveSnapshot(snap);
        const refreshed = await this.adminRepository.getSnapshot();
        return {
          ok: true,
          message: outcome.message,
          snapshot: refreshed,
          data: outcome.data ?? null,
        };
      }

      if (PHASE4_ADMIN_ACTIONS.has(body.action)) {
        const outcome = await this.executeHostingAdminAction(body, {
          staffId,
          actor,
          ipAddress,
        });
        snap.auditLogs = appendAudit(
          snap,
          staffId,
          actor,
          body.action,
          'Provider / Hosting',
          ipAddress,
          'Success',
          { action: body.action },
        );
        await this.adminRepository.saveSnapshot(snap);
        const refreshed = await this.adminRepository.getSnapshot();
        return {
          ok: true,
          message: outcome.message,
          snapshot: refreshed,
          data: outcome.data ?? null,
        };
      }

      let message = 'Action completed';

      switch (body.action) {
        case 'customer.create': {
          const grp =
            snap.groups.find((g) => g.id === body.groupId) ?? snap.groups[0];
          const newCust = {
            id: `CUST-${Math.floor(1100 + Math.random() * 8800)}`,
            name: body.name.trim(),
            email: body.email.trim().toLowerCase(),
            phone: body.phone.trim(),
            company: body.company.trim(),
            country: 'Algeria',
            address: 'Algiers',
            groupId: grp.id,
            groupName: grp.name,
            registeredAt: new Date().toISOString().slice(0, 10),
            lastLogin: 'Never',
            activeServices: 0,
            totalSpendingDzd: 0,
            status: 'Active' as const,
            riskFlag: 'None' as const,
            internalNotes: [],
          };
          snap.customers.unshift(newCust);
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Created customer account',
            newCust.id,
            ipAddress,
            'Success',
            { customerEmail: newCust.email, groupId: newCust.groupId },
          );
          message = `Customer ${newCust.name} (${newCust.id}) created`;
          break;
        }

        case 'customer.toggleStatus': {
          const c = snap.customers.find((x) => x.id === body.customerId);
          if (!c) throw new Error('Customer not found');
          c.status = body.status;
          if (body.status === 'Suspended') {
            const dbUser = await this.prisma.orm.User.where({
              email: c.email.toLowerCase(),
            }).first();
            if (dbUser) {
              const sessions = await this.prisma.orm.UserSession.where({
                userId: dbUser.id,
              }).all();
              for (const s of sessions) {
                await this.prisma.orm.UserSession.where({ id: s.id }).delete();
              }
            }
          }
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            `Customer ${body.status}`,
            c.id,
            ipAddress,
            'Success',
            { customerEmail: c.email, newStatus: body.status },
          );
          message = `Customer ${c.name} marked ${body.status}`;
          break;
        }

        case 'customer.addNote': {
          const c = snap.customers.find((x) => x.id === body.customerId);
          if (!c) throw new Error('Customer not found');
          if (!body.note.trim()) throw new Error('Note cannot be empty');
          c.internalNotes.unshift(body.note.trim());
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Added internal customer note',
            c.id,
            ipAddress,
            'Success',
            { notePreview: body.note.trim().slice(0, 50) },
          );
          message = 'Internal note saved';
          break;
        }

        case 'group.create': {
          snap.groups.push({
            id: `grp_${crypto.randomBytes(3).toString('hex')}`,
            name: body.name.trim(),
            description: body.description.trim(),
            discountPercent: Number(body.discountPercent) || 0,
            customerCount: 0,
          });
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Created customer group',
            body.name,
            ipAddress,
            'Success',
            { discountPercent: body.discountPercent },
          );
          message = `Group "${body.name}" created`;
          break;
        }

        case 'service.toggleStatus': {
          const s = snap.services.find((x) => x.id === body.serviceId);
          if (!s) throw new Error('Service not found');
          s.status = body.status;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            `Service ${body.status}`,
            s.id,
            ipAddress,
            'Success',
            { customerId: s.customerId, serviceType: s.type },
          );
          message = `Service ${s.id} updated to ${body.status}`;
          break;
        }

        case 'domain.toggleLock': {
          const d = snap.domains.find((x) => x.id === body.domainId);
          if (!d) throw new Error('Domain not found');
          d.locked = !d.locked;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            `Domain lock ${d.locked ? 'enabled' : 'disabled'}`,
            d.domain,
            ipAddress,
            'Success',
            { locked: d.locked },
          );
          message = `${d.domain} transfer lock ${d.locked ? 'enabled' : 'disabled'}`;
          break;
        }

        case 'domain.renew': {
          const d = snap.domains.find((x) => x.id === body.domainId);
          if (!d) throw new Error('Domain not found');
          const exp = new Date(d.expiresAt);
          exp.setFullYear(exp.getFullYear() + 1);
          d.expiresAt = exp.toISOString().slice(0, 10);
          d.status = 'Active';
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Domain renewed (+1yr)',
            d.domain,
            ipAddress,
            'Success',
            { newExpirationDate: d.expiresAt },
          );
          message = `${d.domain} renewed until ${d.expiresAt}`;
          break;
        }

        case 'vps.power': {
          const v = snap.vps.find((x) => x.id === body.vpsId);
          if (!v) throw new Error('VPS not found');
          if (this.vpsHypervisor?.isConfigured && this.vpsHypervisor.capabilities.power) {
            const cmd =
              body.command === 'Offline'
                ? 'stop'
                : body.command === 'Restart'
                  ? 'restart'
                  : 'start';
            await this.vpsHypervisor.executePower(1, v.providerResourceId || v.id, cmd);
          }
          v.powerState = body.command === 'Offline' ? 'Offline' : 'Online';
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            `VPS power: ${body.command}`,
            v.hostname,
            ipAddress,
            'Success',
            { command: body.command, newPowerState: v.powerState },
          );
          message = `${v.hostname}: ${body.command} executed`;
          break;
        }

        case 'vps.sync': {
          const v = snap.vps.find((x) => x.id === body.vpsId);
          if (!v) throw new Error('VPS not found');
          if (!this.vpsHypervisor?.isConfigured || !this.vpsHypervisor.capabilities.ipSync) {
            throw new Error('VPS provider is not configured for resource sync');
          }
          const synced = await this.vpsHypervisor.syncInstance(
            1,
            v.providerResourceId || v.id,
          );
          v.ipAddress = synced.publicIp || v.ipAddress;
          v.location = synced.location || v.location;
          v.powerState = synced.powerState === 'Running' ? 'Online' : 'Offline';
          v.cpu = synced.vcpu;
          v.ramGb = synced.ramGb;
          v.storageGb = synced.diskGb;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Synced VPS from provider',
            v.hostname,
            ipAddress,
            'Success',
            { publicIp: v.ipAddress, powerState: v.powerState },
          );
          message = `Synced ${v.hostname} (${v.ipAddress})`;
          break;
        }

        case 'vps.delete': {
          const v = snap.vps.find((x) => x.id === body.vpsId);
          if (!v) throw new Error('VPS not found');
          if (this.vpsHypervisor?.isConfigured && this.vpsHypervisor.capabilities.delete) {
            await this.vpsHypervisor.deleteInstance(1, v.providerResourceId || v.id);
          }
          snap.vps = snap.vps.filter((x) => x.id !== body.vpsId);
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Deleted VPS instance',
            v.hostname,
            ipAddress,
            'Success',
            { vpsId: v.id },
          );
          message = `VPS ${v.hostname} deleted`;
          break;
        }

        case 'email.toggleStatus': {
          const e = snap.emails.find((x) => x.id === body.emailId);
          if (!e) throw new Error('Email service not found');
          e.status = body.status;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            `Email service ${body.status}`,
            e.domain,
            ipAddress,
            'Success',
            { newStatus: body.status },
          );
          message = `Email service for ${e.domain} set to ${body.status}`;
          break;
        }

        case 'ssl.renew': {
          const s = snap.sslCerts.find((x) => x.id === body.sslId);
          if (!s) throw new Error('SSL certificate not found');
          const exp = new Date();
          exp.setDate(exp.getDate() + 90);
          s.issueDate = new Date().toISOString().slice(0, 10);
          s.expirationDate = exp.toISOString().slice(0, 10);
          s.status = 'Active';
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Renewed SSL certificate',
            s.domain,
            ipAddress,
            'Success',
            { newExpirationDate: s.expirationDate },
          );
          message = `SSL renewed for ${s.domain}`;
          break;
        }

        case 'backup.restore': {
          const b = snap.backups.find((x) => x.id === body.backupId);
          if (!b) throw new Error('Backup not found');
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Triggered backup restore',
            `${b.id} (${b.serviceName})`,
            ipAddress,
            'Success',
            { backupType: b.backupType, serviceName: b.serviceName },
          );
          message = `Restore initiated for ${b.serviceName}`;
          break;
        }

        case 'payment.approve': {
          const v = snap.verifications.find(
            (x) => x.id === body.verificationId,
          );
          if (!v) throw new Error('Verification record not found');
          if (v.status !== 'Pending') {
            throw new Error(
              `Payment ${v.reference} already ${v.status.toLowerCase()}.`,
            );
          }
          if (!v.receiptFile || !v.reference) {
            throw new Error(
              'Cannot approve payment without valid receipt evidence',
            );
          }
          const inv = snap.invoices.find((i) => i.id === v.invoiceId);
          const ord = snap.orders.find((o) => o.orderId === v.orderId);
          const cust = snap.customers.find((c) => c.id === v.customerId);
          const productLabel = (ord?.product ?? inv?.description ?? '').trim();
          const category = productLabel.toLowerCase().includes('vps')
            ? 'vps'
            : 'web';
          const fallback = {
            orderId: v.orderId,
            customerName: v.customerName,
            serviceName: ord?.domain ?? 'app.virtanis.dz',
            email: cust?.email ?? '',
            planId: category === 'vps' ? 'v-vps-2' : 'v-start',
            planName: productLabel || 'Hosting Plan',
            category,
            domainName: ord?.domain ?? 'app.virtanis.dz',
            paymentMethod: v.paymentMethod,
            amountDzd: v.amountDzd,
          } as const;

          // Persist the order/payment decision and the provisioning outbox
          // row before mutating the in-memory snapshot, then enqueue.
          await this.persistManualProvisioningTrigger({
            orderId: v.orderId,
            verificationId: v.id,
            fallback,
          });

          v.status = 'Approved';
          v.reviewedBy = String(staffId);
          v.reviewedByName = actor;
          v.reviewedAt = new Date().toISOString();
          v.reviewNotes = body.reviewNotes ?? null;
          if (inv) {
            inv.status = 'Paid';
            inv.paymentEvidence = `${v.paymentMethod} Ref ${v.reference}`;
          }
          if (ord) {
            ord.paymentStatus = 'Paid';
            ord.provisioningStatus = 'Queued';
            if (ord.status === 'Pending_Payment' || ord.status === 'Payment_Review') {
              ord.status = 'Paid';
            }
            ord.providerResponse = 'Provisioning queued after manual payment approval';
          }
          snap.transactions.unshift({
            id: `TXN-${Math.floor(9920 + Math.random() * 800)}`,
            customerName: v.customerName,
            invoiceNumber: inv?.invoiceNumber ?? v.invoiceId,
            paymentMethod: v.paymentMethod,
            amountDzd: v.amountDzd,
            date: new Date().toISOString().slice(0, 10),
            status: 'Paid',
            reference: v.reference,
          });
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Approved manual payment & queued provisioning',
            v.orderId,
            ipAddress,
            'Success',
            { paymentReference: v.reference, amountDzd: v.amountDzd, invoiceId: v.invoiceId },
          );
          message = `Payment ${v.reference} approved and provisioning queued`;

          // Notify customer of approval
          if (cust?.email) {
            try {
              await sendPaymentDecisionEmail({
                to: cust.email,
                customerName: v.customerName,
                orderId: v.orderId,
                amountDzd: v.amountDzd,
                decision: 'approved',
                reference: v.reference,
                reviewNotes: v.reviewNotes ?? undefined,
              });
            } catch {
              // Don't fail the approval if email fails
            }
          }
          break;
        }

        case 'payment.reject': {
          const v = snap.verifications.find(
            (x) => x.id === body.verificationId,
          );
          if (!v) throw new Error('Verification record not found');
          if (v.status !== 'Pending') {
            throw new Error(
              `Payment ${v.reference} already ${v.status.toLowerCase()}.`,
            );
          }
          v.status = 'Rejected';
          v.reviewedBy = String(staffId);
          v.reviewedByName = actor;
          v.reviewedAt = new Date().toISOString();
          v.reviewNotes = body.reviewNotes ?? null;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Rejected payment receipt',
            v.id,
            ipAddress,
            'Success',
            { paymentReference: v.reference, amountDzd: v.amountDzd },
          );
          message = `Payment ${v.id} rejected`;

          // Notify customer of rejection
          const cust = snap.customers.find((c) => c.id === v.customerId);
          if (cust?.email) {
            try {
              await sendPaymentDecisionEmail({
                to: cust.email,
                customerName: v.customerName,
                orderId: v.orderId,
                amountDzd: v.amountDzd,
                decision: 'rejected',
                reference: v.reference,
                reviewNotes: v.reviewNotes ?? undefined,
              });
            } catch {
              // Don't fail the rejection if email fails
            }
          }
          break;
        }

        case 'order.create': {
          const cust =
            snap.customers.find((c) => c.id === body.customerId) ??
            snap.customers[0];
          if (!cust) throw new Error('Customer not found');
          const orderId = `VRT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
          await this.prisma.orm.Order.create({
            orderId,
            fullName: cust.name,
            email: cust.email,
            phone: cust.phone ?? '',
            category: 'web',
            planId: 'custom',
            planName: body.product.trim(),
            domainOption: 'existing',
            domainName: body.domain.trim(),
            paymentMethod: 'Bank_Transfer',
            productLabel: body.product.trim(),
            totalAmountDzd: String(Number(body.amountDzd)),
            currency: 'DZD',
            status: 'Pending_Payment',
          });
          snap.orders.unshift({
            orderId,
            customerId: cust.id,
            customerName: cust.name,
            product: body.product.trim(),
            domain: body.domain.trim(),
            amountDzd: Number(body.amountDzd),
            paymentMethod: 'Bank Transfer',
            paymentStatus: 'Pending',
            provisioningStatus: 'Queued',
            status: 'Pending_Payment',
            createdAt: new Date().toISOString().slice(0, 10),
            providerResponse: 'Manual order created by staff',
            internalNotes: `Created by ${actor}`,
          });
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Created manual order',
            orderId,
            ipAddress,
            'Success',
            { customerId: cust.id, product: body.product, domain: body.domain, amountDzd: body.amountDzd },
          );
          message = `Order ${orderId} created`;
          break;
        }

        case 'order.retryProvision': {
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          if (ord.paymentStatus !== 'Paid') {
            throw new Error('Order must be Paid before provisioning');
          }
          const cust = snap.customers.find((c) => c.id === ord.customerId);
          const category = ord.product.toLowerCase().includes('vps')
            ? ('vps' as const)
            : ('web' as const);
          await this.persistManualProvisioningTrigger({
            orderId: ord.orderId,
            fallback: {
              orderId: ord.orderId,
              customerName: ord.customerName,
              serviceName: ord.domain,
              email: cust?.email ?? '',
              planId: category === 'vps' ? 'v-vps-2' : 'v-start',
              planName: ord.product,
              category,
              domainName: ord.domain,
              paymentMethod: ord.paymentMethod,
              amountDzd: ord.amountDzd,
            },
          });
          ord.provisioningStatus = 'Queued';
          ord.providerResponse = 'Provisioning re-queued by staff';
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Retried order provisioning',
            ord.orderId,
            ipAddress,
            'Success',
            { product: ord.product, domain: ord.domain },
          );
          message = `Order ${ord.orderId} provisioning queued`;
          break;
        }

        case 'order.approvePayment': {
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          const result = executeOrderTransition(
            ord.status as OrderStatus,
            'Paid',
          );
          if (!result.ok) throw new Error(result.reason);
          const cust = snap.customers.find((c) => c.id === ord.customerId);
          const category = ord.product.toLowerCase().includes('vps')
            ? ('vps' as const)
            : ('web' as const);
          await this.persistManualProvisioningTrigger({
            orderId: ord.orderId,
            fallback: {
              orderId: ord.orderId,
              customerName: ord.customerName,
              serviceName: ord.domain,
              email: cust?.email ?? '',
              planId: category === 'vps' ? 'v-vps-2' : 'v-start',
              planName: ord.product,
              category,
              domainName: ord.domain,
              paymentMethod: ord.paymentMethod,
              amountDzd: ord.amountDzd,
            },
          });
          ord.status = 'Paid';
          ord.paymentStatus = 'Paid';
          ord.provisioningStatus = 'Queued';
          ord.providerResponse = 'Payment approved by staff; provisioning queued';
          ord.internalNotes = `Payment approved by ${actor}`;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Approved order payment',
            ord.orderId,
            ipAddress,
            'Success',
            { orderId: ord.orderId, product: ord.product, amountDzd: ord.amountDzd },
          );
          message = `Order ${ord.orderId} payment approved`;
          break;
        }

        case 'order.rejectPayment': {
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          const result = executeOrderTransition(
            ord.status as OrderStatus,
            'Payment_Failed',
          );
          if (!result.ok) throw new Error(result.reason);
          ord.status = 'Payment_Failed';
          ord.paymentStatus = 'Failed';
          ord.providerResponse = 'Payment rejected by staff';
          ord.internalNotes = `Payment rejected by ${actor}`;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Rejected order payment',
            ord.orderId,
            ipAddress,
            'Success',
            { orderId: ord.orderId, product: ord.product },
          );
          message = `Order ${ord.orderId} payment rejected`;
          break;
        }

        case 'order.startProvisioning': {
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          const result = executeOrderTransition(
            ord.status as OrderStatus,
            'Provisioning',
          );
          if (!result.ok) throw new Error(result.reason);
          ord.status = 'Provisioning';
          ord.provisioningStatus = 'Processing';
          ord.providerResponse = 'Provisioning started';
          ord.internalNotes = `Provisioning started by ${actor}`;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Started order provisioning',
            ord.orderId,
            ipAddress,
            'Success',
            { orderId: ord.orderId, product: ord.product, domain: ord.domain },
          );
          message = `Order ${ord.orderId} provisioning started`;
          break;
        }

        case 'order.completeProvisioning': {
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          const result = executeOrderTransition(
            ord.status as OrderStatus,
            'Active',
          );
          if (!result.ok) throw new Error(result.reason);
          ord.status = 'Active';
          ord.provisioningStatus = 'Completed';
          ord.providerResponse = 'Provisioning completed';
          ord.internalNotes = `Provisioning completed by ${actor}`;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Completed order provisioning',
            ord.orderId,
            ipAddress,
            'Success',
            { orderId: ord.orderId, product: ord.product, domain: ord.domain },
          );
          message = `Order ${ord.orderId} provisioned and active`;
          break;
        }

        case 'order.failProvisioning': {
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          const result = executeOrderTransition(
            ord.status as OrderStatus,
            'Provisioning_Failed',
          );
          if (!result.ok) throw new Error(result.reason);
          ord.status = 'Provisioning_Failed';
          ord.provisioningStatus = 'Failed';
          ord.providerResponse = 'Provisioning failed';
          ord.internalNotes = `Provisioning failed by ${actor}`;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Failed order provisioning',
            ord.orderId,
            ipAddress,
            'Success',
            { orderId: ord.orderId, product: ord.product, domain: ord.domain },
          );
          message = `Order ${ord.orderId} provisioning failed`;
          break;
        }

        case 'order.cancel': {
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          const result = executeOrderTransition(
            ord.status as OrderStatus,
            'Cancelled',
          );
          if (!result.ok) throw new Error(result.reason);
          ord.status = 'Cancelled';
          ord.providerResponse = 'Order cancelled by staff';
          ord.internalNotes = `Order cancelled by ${actor}`;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Cancelled order',
            ord.orderId,
            ipAddress,
            'Success',
            { orderId: ord.orderId, product: ord.product, status: ord.status },
          );
          message = `Order ${ord.orderId} cancelled`;
          break;
        }

        case 'order.requestRefund': {
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          const result = executeOrderTransition(
            ord.status as OrderStatus,
            'Refund_Pending',
          );
          if (!result.ok) throw new Error(result.reason);
          ord.status = 'Refund_Pending';
          ord.providerResponse = 'Refund requested';
          ord.internalNotes = `Refund requested by ${actor}`;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Requested order refund',
            ord.orderId,
            ipAddress,
            'Success',
            { orderId: ord.orderId, product: ord.product, amountDzd: ord.amountDzd },
          );
          message = `Order ${ord.orderId} refund requested`;
          break;
        }

        case 'order.processRefund': {
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          const result = executeOrderTransition(
            ord.status as OrderStatus,
            'Refunded',
          );
          if (!result.ok) throw new Error(result.reason);
          ord.status = 'Refunded';
          ord.providerResponse = 'Refund processed';
          ord.internalNotes = `Refund processed by ${actor}`;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Processed order refund',
            ord.orderId,
            ipAddress,
            'Success',
            { orderId: ord.orderId, product: ord.product, amountDzd: ord.amountDzd },
          );
          message = `Order ${ord.orderId} refunded`;
          break;
        }

        case 'order.reverseRefund': {
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          const result = executeOrderTransition(
            ord.status as OrderStatus,
            'Active',
          );
          if (!result.ok) throw new Error(result.reason);
          ord.status = 'Active';
          ord.providerResponse = 'Refund reversed';
          ord.internalNotes = `Refund reversed by ${actor}`;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Reversed order refund',
            ord.orderId,
            ipAddress,
            'Success',
            { orderId: ord.orderId, product: ord.product },
          );
          message = `Order ${ord.orderId} refund reversed`;
          break;
        }

        case 'order.suspend': {
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          const result = executeOrderTransition(
            ord.status as OrderStatus,
            'Suspended',
          );
          if (!result.ok) throw new Error(result.reason);
          ord.status = 'Suspended';
          ord.providerResponse = 'Service suspended';
          ord.internalNotes = `Service suspended by ${actor}`;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Suspended order service',
            ord.orderId,
            ipAddress,
            'Success',
            { orderId: ord.orderId, product: ord.product },
          );
          message = `Order ${ord.orderId} service suspended`;
          break;
        }

        case 'order.unsuspend': {
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          const result = executeOrderTransition(
            ord.status as OrderStatus,
            'Active',
          );
          if (!result.ok) throw new Error(result.reason);
          ord.status = 'Active';
          ord.providerResponse = 'Service unsuspended';
          ord.internalNotes = `Service unsuspended by ${actor}`;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Unsuspended order service',
            ord.orderId,
            ipAddress,
            'Success',
            { orderId: ord.orderId, product: ord.product },
          );
          message = `Order ${ord.orderId} service unsuspended`;
          break;
        }

        case 'order.expire': {
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          const result = executeOrderTransition(
            ord.status as OrderStatus,
            'Expired',
          );
          if (!result.ok) throw new Error(result.reason);
          ord.status = 'Expired';
          ord.providerResponse = 'Service expired';
          ord.internalNotes = `Service expired`;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Expired order service',
            ord.orderId,
            ipAddress,
            'Success',
            { orderId: ord.orderId, product: ord.product },
          );
          message = `Order ${ord.orderId} service expired`;
          break;
        }

        case 'order.reconcile': {
          if (!this.webhooks) {
            throw new Error('Webhook service is not available.');
          }
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          const result = await this.webhooks.reconcilePayment(
            body.orderId,
            body.checkoutId,
          );
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Reconciled order payment',
            ord.orderId,
            ipAddress,
            'Success',
            {
              orderId: ord.orderId,
              gatewayStatus: result.gatewayStatus,
              orderStatus: result.orderStatus,
              changed: result.changed,
            },
          );
          message = result.changed
            ? `Order ${ord.orderId} reconciled: ${result.orderStatus}`
            : `Order ${ord.orderId} already at ${result.orderStatus}`;
          break;
        }

        case 'refund.create': {
          if (!this.webhooks) {
            throw new Error('Webhook service is not available.');
          }
          const ord = snap.orders.find((o) => o.orderId === body.orderId);
          if (!ord) throw new Error('Order not found');
          if (ord.status !== 'Paid' && ord.status !== 'Active') {
            throw new Error('Only paid or active orders can be refunded.');
          }
          const refundAmount = Math.max(
            0,
            Number(body.amountDzd ?? ord.amountDzd),
          );
          if (refundAmount > ord.amountDzd) {
            throw new Error('Refund amount exceeds order total.');
          }

          // Find the payment record to get the Chargily checkout ID.
          // Payment.orderId is the numeric order.id, so look up the order row first.
          const orderRow = await this.prisma.orm.Order.where({
            orderId: body.orderId,
          }).first();
          const paymentByOrder = orderRow
            ? await this.prisma.orm.Payment.where({ orderId: orderRow.id }).first()
            : null;
          const checkoutId =
            paymentByOrder?.providerRef ?? body.checkoutId ?? null;

          if (!checkoutId) {
            throw new Error(
              'No Chargily checkout reference found for this order.',
            );
          }

          try {
            await refundChargilyCheckout(
              process.env.CHARGILY_API_KEY ?? '',
              checkoutId,
              refundAmount,
            );
          } catch (err) {
            console.error(
              `Failed to process refund for order ${body.orderId}:`,
              formatErrorForLog(err),
            );
            throw new Error('Refund could not be processed.');
          }

          const reconcileResult = executeOrderTransition(
            ord.status as OrderStatus,
            'Refund_Pending',
          );
          if (!reconcileResult.ok) throw new Error(reconcileResult.reason);
          ord.status = 'Refund_Pending';
          ord.providerResponse = `Refund of ${refundAmount} DA requested`;
          ord.internalNotes = `Refund requested by ${actor}: ${body.reason ?? 'no reason'}`;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Created order refund',
            ord.orderId,
            ipAddress,
            'Success',
            {
              orderId: ord.orderId,
              amountDzd: refundAmount,
              checkoutId,
            },
          );
          message = `Refund of ${refundAmount} DA requested for order ${ord.orderId}`;
          break;
        }

        case 'invoice.create': {
          const cust =
            snap.customers.find((c) => c.id === body.customerId) ??
            snap.customers[0];
          const invNum = `${snap.settings.invoicePrefix}${Math.floor(1050 + Math.random() * 890)}`;
          snap.invoices.unshift({
            id: `INV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
            invoiceNumber: invNum,
            customerId: cust.id,
            customerName: cust.name,
            description: body.description.trim(),
            issueDate: new Date().toISOString().slice(0, 10),
            dueDate: new Date(Date.now() + 7 * 86400000)
              .toISOString()
              .slice(0, 10),
            subtotalDzd: Number(body.amountDzd),
            taxDzd: 0,
            amountDzd: Number(body.amountDzd),
            status: 'Unpaid',
          });
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Created invoice',
            invNum,
            ipAddress,
            'Success',
            { customerId: cust.id, description: body.description, amountDzd: body.amountDzd },
          );
          message = `Invoice ${invNum} created`;
          break;
        }

        case 'invoice.markPaid': {
          const inv = snap.invoices.find((i) => i.id === body.invoiceId);
          if (!inv) throw new Error('Invoice not found');
          if (!body.evidence.trim())
            throw new Error('Payment evidence is required');
          inv.status = 'Paid';
          inv.paymentEvidence = body.evidence.trim();
          const cust = snap.customers.find((c) => c.id === inv.customerId);
          if (cust?.email) {
            await sendPaymentReceiptEmail({
              to: cust.email,
              customerName: cust.name,
              invoiceNumber: inv.invoiceNumber,
              amountDzd: inv.amountDzd,
              paymentMethod: 'Verified Manual Transfer',
              reference: body.evidence.trim(),
            });
          }
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Marked invoice paid',
            inv.invoiceNumber,
            ipAddress,
            'Success',
            { paymentEvidence: body.evidence, amountDzd: inv.amountDzd },
          );
          message = `${inv.invoiceNumber} marked as Paid`;
          break;
        }

        case 'invoice.creditNote': {
          const inv = snap.invoices.find((i) => i.id === body.invoiceId);
          if (!inv) throw new Error('Invoice not found');
          if (inv.status !== 'Paid' && inv.status !== 'Unpaid') {
            throw new Error(
              `Cannot create credit note for invoice in ${inv.status} status.`,
            );
          }
          const creditNoteAmount = Math.max(0, Number(body.amountDzd));
          if (creditNoteAmount > inv.amountDzd) {
            throw new Error('Credit note amount exceeds invoice total.');
          }
          const creditNoteNumber = `CN-${inv.invoiceNumber}-${Math.floor(
            1000 + Math.random() * 8999,
          )}`;
          snap.creditNotes.unshift({
            id: `CN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
            creditNoteNumber,
            invoiceId: inv.id,
            userId: inv.customerId,
            amountDzd: creditNoteAmount,
            currency: inv.currency ?? 'DZD',
            reason: body.reason.trim(),
            status: 'Issued',
            issuedAt: new Date().toISOString().slice(0, 10),
            appliedAt: null,
          });
          // Reduce invoice total by credit note amount
          inv.amountDzd = inv.amountDzd - creditNoteAmount;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Created credit note',
            creditNoteNumber,
            ipAddress,
            'Success',
            {
              invoiceId: inv.invoiceNumber,
              creditNoteNumber,
              amountDzd: creditNoteAmount,
              reason: body.reason,
            },
          );
          message = `Credit note ${creditNoteNumber} created for ${creditNoteAmount} DA`;
          break;
        }

        case 'invoice.email': {
          const inv = snap.invoices.find((i) => i.id === body.invoiceId);
          if (!inv) throw new Error('Invoice not found');

          // Generate PDF
          const items: Array<{
            label: string;
            quantity: number;
            unitPriceDzd: number;
            taxDzd: number;
            totalDzd: number;
          }> = [];
          const pdfBuffer = await generateInvoicePdf({
            invoiceNumber: inv.invoiceNumber,
            issueDate: inv.issueDate,
            dueDate: inv.dueDate,
            description: inv.description,
            subtotalDzd: Number(inv.subtotalDzd),
            taxDzd: Number(inv.taxDzd),
            totalDzd: Number(inv.amountDzd),
            currency: inv.currency ?? 'DZD',
            status: inv.status,
            customerName: inv.customerName,
            customerId: inv.customerId,
            tvaNumber: inv.tvaNumber ?? undefined,
            nifNumber: inv.nifNumber ?? undefined,
            rcNumber: inv.rcNumber ?? undefined,
            taxRate: Number(inv.taxRate ?? 19),
            taxExempt: inv.taxExempt ?? false,
            taxNote: inv.taxNote ?? undefined,
            items: items,
          });

          const cust = snap.customers.find((c) => c.id === inv.customerId);
          if (cust?.email) {
            try {
              await sendInvoiceEmail({
                to: cust.email,
                customerName: inv.customerName,
                invoiceNumber: inv.invoiceNumber,
                amountDzd: Number(inv.amountDzd),
                pdfBuffer,
              });
            } catch {
              // Don't fail if email fails
            }
          }

          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Emailed invoice',
            inv.invoiceNumber,
            ipAddress,
            'Success',
            { invoiceId: inv.invoiceNumber, customerId: inv.customerId },
          );
          message = `Invoice ${inv.invoiceNumber} emailed to ${cust?.email ?? 'customer'}`;
          break;
        }

        case 'refund.process': {
          const r = snap.refunds.find((x) => x.id === body.refundId);
          if (!r) throw new Error('Refund request not found');
          r.status = body.status;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            `Refund ${body.status}`,
            r.id,
            ipAddress,
            'Success',
            { previousStatus: r.status, newStatus: body.status, amountDzd: r.amountDzd },
          );
          message = `Refund ${r.id} updated to ${body.status}`;
          break;
        }

        case 'coupon.create': {
          snap.coupons.unshift({
            id: `CPN-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
            code: body.code.trim().toUpperCase(),
            discountType: body.discountType,
            discountValue: Number(body.discountValue),
            validUntil: new Date(Date.now() + 60 * 86400000)
              .toISOString()
              .slice(0, 10),
            maxUses: Number(body.maxUses) || 100,
            usedCount: 0,
            productScope: 'All Packages',
            groupScope: 'All Groups',
            minOrderDzd: 1990,
            active: true,
          });
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Created promo coupon',
            body.code.toUpperCase(),
            ipAddress,
            'Success',
            { discountType: body.discountType, discountValue: body.discountValue, maxUses: body.maxUses },
          );
          message = `Coupon ${body.code.toUpperCase()} created`;
          break;
        }

        case 'provider.test': {
          const prv = snap.providers.find((x) => x.id === body.providerId);
          if (!prv) throw new Error('Provider not found');
          prv.lastSync = new Date().toISOString();
          prv.connectionStatus = 'Online';
          prv.apiStatus = 'Healthy';
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Tested provider API connection',
            prv.name,
            ipAddress,
            'Success',
            { providerType: prv.type },
          );
          message = `Connection verified: ${prv.name} (Healthy)`;
          break;
        }

        case 'server.toggleMaintenance': {
          const srv = snap.servers.find((x) => x.id === body.serverId);
          if (!srv) throw new Error('Server not found');
          srv.status = srv.status === 'Maintenance' ? 'Online' : 'Maintenance';
          srv.acceptingOrders = srv.status === 'Online';
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            `Server status -> ${srv.status}`,
            srv.name,
            ipAddress,
            'Success',
            { newStatus: srv.status, acceptingOrders: srv.acceptingOrders },
          );
          message = `${srv.name} set to ${srv.status}`;
          break;
        }

        case 'server.configure': {
          const srv = snap.servers.find((x) => x.id === body.serverId);
          if (!srv) throw new Error('Server not found');
          if (body.maxAccounts !== undefined) {
            srv.maxAccounts =
              body.maxAccounts === null ? null : Math.max(1, Number(body.maxAccounts));
          }
          if (body.maxStorageGb !== undefined) {
            srv.maxStorageGb =
              body.maxStorageGb === null
                ? null
                : Math.max(1, Number(body.maxStorageGb));
          }
          if (typeof body.acceptingOrders === 'boolean') {
            srv.acceptingOrders = body.acceptingOrders;
          }
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Configured server capacity',
            srv.name,
            ipAddress,
            'Success',
            {
              maxAccounts: srv.maxAccounts ?? null,
              maxStorageGb: srv.maxStorageGb ?? null,
              acceptingOrders: srv.acceptingOrders,
            },
          );
          message = `${srv.name} capacity updated`;
          break;
        }

        case 'coupon.toggle': {
          const c = snap.coupons.find((x) => x.id === body.couponId);
          if (!c) throw new Error('Coupon not found');
          c.active = !c.active;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            `Coupon ${c.active ? 'activated' : 'deactivated'}`,
            c.code,
            ipAddress,
            'Success',
            { active: c.active },
          );
          message = `Coupon ${c.code} ${c.active ? 'activated' : 'deactivated'}`;
          break;
        }

        case 'coupon.delete': {
          const c = snap.coupons.find((x) => x.id === body.couponId);
          if (!c) throw new Error('Coupon not found');
          const numericId = Number(c.id);
          if (Number.isInteger(numericId)) {
            await this.prisma.orm.CouponPromotion.where({ id: numericId }).update({
              deletedAt: Temporal.Now.instant(),
              active: false,
            });
          }
          snap.coupons = snap.coupons.filter((x) => x.id !== body.couponId);
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Deleted promo coupon',
            c.code,
            ipAddress,
            'Success',
            {},
          );
          message = `Coupon ${c.code} deleted`;
          break;
        }

        case 'provider.create': {
          const externalId = `PRV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          const maxAccounts =
            body.maxAccounts !== undefined && body.maxAccounts !== null
              ? Math.max(1, Number(body.maxAccounts))
              : null;
          const maxStorageGb =
            body.maxStorageGb !== undefined && body.maxStorageGb !== null
              ? Math.max(1, Number(body.maxStorageGb))
              : null;
          const parsedNameservers = Array.isArray(body.nameservers)
            ? body.nameservers.map((n) => String(n).trim()).filter(Boolean)
            : typeof body.nameservers === 'string'
              ? body.nameservers
                  .split(',')
                  .map((n) => n.trim())
                  .filter(Boolean)
              : null;
          const nameservers =
            parsedNameservers && parsedNameservers.length > 0
              ? parsedNameservers
              : null;
          const acceptingOrders =
            typeof body.acceptingOrders === 'boolean' ? body.acceptingOrders : true;
          const created = await this.prisma.orm.HostingProvider.create({
            externalId,
            name: body.name.trim(),
            type: body.type.trim(),
            location: body.location.trim(),
            website: body.website?.trim() || null,
            endpoint: body.endpoint.trim(),
            authMethod: body.authMethod.trim(),
            maskedSecret: body.apiToken?.trim() ? 'whm_••••••••••••' : '••••••••',
            connectionStatus: 'Configured',
            apiStatus: 'Pending Test',
            activeServices: 0,
            maxAccounts,
            maxStorageGb,
            allocatedStorageGb: 0,
            acceptingOrders,
            nameservers: nameservers as any,
            providerKind: body.providerKind?.trim() || 'plus_datacenter',
            maintenanceMode: false,
            capabilities: {} as any,
          });
          if (
            this.hostingAdmin &&
            (body.apiUsername?.trim() || body.apiToken?.trim())
          ) {
            await this.hostingAdmin.configureProvider(
              {
                providerId: externalId,
                ...(body.apiUsername?.trim()
                  ? { apiUsername: body.apiUsername.trim() }
                  : {}),
                ...(body.apiToken?.trim() ? { apiToken: body.apiToken.trim() } : {}),
              },
              { staffId, actor, ipAddress },
            );
          }
          if (
            created.type === 'Web Hosting Panel' ||
            created.type === 'KVM / Cloud'
          ) {
            const srvExtId = `SRV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
            let host = created.endpoint;
            try {
              host = new URL(
                /^[a-z]+:\/\//i.test(created.endpoint)
                  ? created.endpoint
                  : `https://${created.endpoint}`,
              ).hostname;
            } catch {
              // keep raw endpoint if not a URL
            }
            const createdServer = await this.prisma.orm.ProviderServer.create({
              externalId: srvExtId,
              name: host || created.name,
              providerId: created.id,
              location: created.location,
              ipAddress: host || '0.0.0.0',
              serverType:
                created.type === 'KVM / Cloud' ? 'KVM Hypervisor' : 'Shared Web',
              activeServices: 0,
              maxAccounts,
              maxStorageGb,
              allocatedStorageGb: 0,
              acceptingOrders,
              status: 'Online',
            });
            snap.servers.push({
              id: srvExtId,
              name: createdServer.name,
              providerId: String(created.id),
              providerName: created.name,
              location: createdServer.location,
              ipAddress: createdServer.ipAddress,
              serverType: createdServer.serverType,
              activeServices: 0,
              maxAccounts,
              maxStorageGb,
              allocatedStorageGb: 0,
              cpuPercent: null,
              ramPercent: null,
              storagePercent: null,
              acceptingOrders,
              status: 'Online',
              lastCheck: null,
            });
          }
          snap.providers.push({
            id: externalId,
            numericId: created.id,
            name: created.name,
            type: created.type,
            location: created.location,
            website: created.website ?? '',
            endpoint: created.endpoint,
            authMethod: created.authMethod,
            maskedSecret: created.maskedSecret,
            connectionStatus: created.connectionStatus,
            apiStatus: created.apiStatus,
            activeServices: 0,
            maxAccounts,
            maxStorageGb,
            allocatedStorageGb: 0,
            acceptingOrders,
            nameservers,
            lastSync: null,
            providerKind: created.providerKind ?? null,
            defaultServer: null,
            defaultPackage: null,
            maintenanceMode: false,
            capabilities: {},
          });
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Added hosting provider',
            created.name,
            ipAddress,
            'Success',
            {
              type: created.type,
              endpoint: created.endpoint,
              maxAccounts,
              acceptingOrders,
            },
          );
          message = `Provider ${created.name} added`;
          break;
        }

        case 'job.retry': {
          const job = snap.provisioningJobs.find((x) => x.id === body.jobId);
          if (!job) throw new Error('Provisioning job not found');
          if (this.provisioningAdmin && Number.isInteger(Number(body.jobId))) {
            await this.provisioningAdmin.retryJob(Number(body.jobId), String(staffId), actor, ipAddress);
          } else {
            job.status = 'Queued';
            job.attempts += 1;
            job.errorMessage = null;
          }
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Retried provisioning job',
            job.id,
            ipAddress,
            'Success',
            { previousStatus: 'Retrying', attempts: job.attempts },
          );
          message = `Job ${job.id} completed`;
          break;
        }

        case 'ticket.reply': {
          const t = snap.tickets.find((x) => x.id === body.ticketId);
          if (!t) throw new Error('Ticket not found');
          if (!body.body.trim()) throw new Error('Message cannot be empty');
          t.messages.push({
            id: `msg_${crypto.randomBytes(3).toString('hex')}`,
            author:
              body.kind === 'internal_note'
                ? `${actor} (Internal Note)`
                : actor,
            kind: body.kind,
            body: body.body.trim(),
            createdAt: new Date().toISOString(),
          });
          t.lastUpdate = new Date().toISOString();
          if (body.kind === 'staff') {
            t.status = 'Answered';
            const cust = snap.customers.find((c) => c.id === t.customerId);
            if (cust?.email) {
              await sendTicketNotificationEmail({
                to: cust.email,
                ticketNumber: t.ticketNumber,
                subject: t.subject,
                authorName: actor,
                message: body.body.trim(),
                isStaffReply: true,
              });
            }
          }
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            body.kind === 'internal_note'
              ? 'Added internal ticket note'
              : 'Replied to ticket',
            t.ticketNumber,
            ipAddress,
            'Success',
            { kind: body.kind, messagePreview: body.body.trim().slice(0, 50) },
          );
          message =
            body.kind === 'internal_note'
              ? 'Internal note added'
              : 'Reply sent to customer';
          break;
        }

        case 'ticket.setStatus': {
          const t = snap.tickets.find((x) => x.id === body.ticketId);
          if (!t) throw new Error('Ticket not found');
          t.status = body.status;
          t.lastUpdate = new Date().toISOString();
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            `Ticket status -> ${body.status}`,
            t.ticketNumber,
            ipAddress,
            'Success',
            { newStatus: body.status },
          );
          message = `Ticket ${t.ticketNumber} marked ${body.status}`;
          break;
        }

        case 'kb.create': {
          snap.articles.unshift({
            id: `art_${crypto.randomBytes(3).toString('hex')}`,
            title: body.title.trim(),
            category: body.category.trim(),
            published: true,
            updatedAt: new Date().toISOString().slice(0, 10),
            summary: body.summary.trim(),
          });
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Published KB article',
            body.title,
            ipAddress,
            'Success',
            { category: body.category },
          );
          message = 'Knowledge base article published';
          break;
        }

        case 'task.toggle': {
          const t = snap.tasks.find((x) => x.id === body.taskId);
          if (!t) throw new Error('Task not found');
          t.enabled = !t.enabled;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            `Automated task ${t.enabled ? 'enabled' : 'disabled'}`,
            t.name,
            ipAddress,
            'Success',
            { enabled: t.enabled },
          );
          message = `${t.name} ${t.enabled ? 'enabled' : 'disabled'}`;
          break;
        }

        case 'task.runNow': {
          const t = snap.tasks.find((x) => x.id === body.taskId);
          if (!t) throw new Error('Task not found');
          const dispatched = this.queueProducer
            ? await this.queueProducer.triggerTaskNow(t.name)
            : 'inline';
          t.lastExecution = new Date().toISOString();
          t.status = 'Active';
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Executed automated task',
            t.name,
            ipAddress,
            'Success',
            { dispatched },
          );
          message = `Executed ${t.name} (${dispatched})`;
          break;
        }

        case 'automation.sendRenewalReminder': {
          const svc = snap.services.find((s) => s.id === body.serviceId);
          if (!svc) throw new Error('Service not found');
          const cust = snap.customers.find((c) => c.id === svc.customerId);
          if (!cust) throw new Error('Customer not found');
          if (this.queueProducer) {
            await this.queueProducer.scheduleRenewalReminder({
              userId: cust.id,
              email: cust.email,
              fullName: cust.name,
              serviceId: svc.id,
              serviceName: svc.name,
              domainOrHost: svc.domainOrHost,
              renewsAt: svc.nextDueDate,
              amountDzd: svc.sellingPriceDzd,
            });
          }
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Queued renewal reminder',
            `${svc.domainOrHost} (${cust.email})`,
            ipAddress,
            'Success',
            { serviceId: svc.id },
          );
          message = `Renewal reminder queued for ${cust.email} (${svc.domainOrHost})`;
          break;
        }

        case 'automation.generateRenewalInvoice': {
          const svc = snap.services.find((s) => s.id === body.serviceId);
          if (!svc) throw new Error('Service not found');
          const cust = snap.customers.find((c) => c.id === svc.customerId);
          if (!cust) throw new Error('Customer not found');
          const invNum = `${snap.settings.invoicePrefix || 'INV-2026-'}${Math.floor(1000 + Math.random() * 8999)}`;
          const todayStr = new Date().toISOString().slice(0, 10);
          snap.invoices.unshift({
            id: `inv_${crypto.randomBytes(4).toString('hex')}`,
            invoiceNumber: invNum,
            customerId: cust.id,
            customerName: cust.name,
            subtotalDzd: svc.sellingPriceDzd,
            taxDzd: 0,
            amountDzd: svc.sellingPriceDzd,
            status: 'Unpaid',
            issueDate: todayStr,
            dueDate: svc.nextDueDate || todayStr,
            description: `Renewal: ${svc.name} (${svc.domainOrHost})`,
          });
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Generated renewal invoice',
            `${invNum} (${svc.domainOrHost})`,
            ipAddress,
            'Success',
            { serviceId: svc.id, amountDzd: svc.sellingPriceDzd },
          );
          message = `Renewal invoice ${invNum} generated for ${cust.name}`;
          break;
        }

        case 'email.retry': {
          const log = await this.prisma.orm.EmailLog.where({
            id: body.emailLogId,
          }).first();
          if (!log) throw new Error('Email log not found');
          const meta =
            log.metadata && typeof log.metadata === 'object'
              ? (log.metadata as Record<string, unknown>)
              : {};
          const templateKey = (meta.templateKey as any) || 'hosting_renewal_reminder';
          const vars =
            meta.vars && typeof meta.vars === 'object'
              ? (meta.vars as Record<string, unknown>)
              : { customerName: log.toName ?? 'Client' };
          try {
            const res = await sendBilingualTemplateEmail({
              to: log.toEmail,
              template: templateKey,
              vars,
              strict: true,
            });
            await this.prisma.orm.EmailLog.where({ id: log.id }).update({
              status: 'Sent',
              providerId:
                res && 'messageId' in res ? (res.messageId ?? null) : null,
              errorMessage: null,
              sentAt: Temporal.Now.instant(),
            });
            message = `Retried email delivery to ${log.toEmail}`;
          } catch (err) {
            await this.prisma.orm.EmailLog.where({ id: log.id }).update({
              status: 'Failed',
              errorMessage: formatErrorForLog(err).slice(0, 500),
            });
            throw err;
          }
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Retried failed email',
            log.toEmail,
            ipAddress,
            'Success',
            { emailLogId: log.id },
          );
          break;
        }

        case 'email.verifyDns': {
          const domain = body.domain?.trim() || 'virtanis.net';
          const dnsResult = await verifyEmailDnsRecords(domain);
          await this.adminRepository.saveSnapshot(snap);
          return {
            ok: true,
            message: dnsResult.allConfigured
              ? `All email DNS records (SPF, DKIM, DMARC) verified for ${domain}`
              : `Email DNS check completed for ${domain}: some records are missing`,
            data: dnsResult,
            snapshot: snap,
          };
        }

        case 'automation.sendTestTemplate': {
          const tpl = snap.templates.find((t) => t.id === body.templateId);
          if (!tpl) throw new Error('Template not found');
          if (this.queueProducer) {
            await this.queueProducer.enqueueEmail({
              template: 'renewal_reminder',
              to: session.email,
              dedupeKey: `test-tpl-${tpl.id}-${Date.now()}`,
              data: {
                customerName: actor,
                serviceName: tpl.name,
                domainOrHost: 'test.virtanis.net',
                renewsAt: new Date().toISOString().slice(0, 10),
                amountDzd: 2500,
              },
            });
          }
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Sent test notification template',
            `${tpl.name} -> ${session.email}`,
            ipAddress,
            'Success',
            { templateId: tpl.id },
          );
          message = `Test email for "${tpl.name}" queued to ${session.email}`;
          break;
        }

        case 'staff.create': {
          // Only staff roles can be granted, and a staff member can never
          // create an account with more privileges than their own role.
          if (!STAFF_ROLES.includes(body.role)) {
            throw new Error('Invalid staff role');
          }
          if (!session.role || !roleAtLeast(session.role, body.role)) {
            throw new Error(
              'Cannot create a staff member with a role higher than your own',
            );
          }
          const cleanEmail = body.email.trim().toLowerCase();
          if (snap.staff.some((s) => s.email.toLowerCase() === cleanEmail)) {
            throw new Error('A staff account with this email already exists');
          }
          const roleLabel = ROLE_LABELS[body.role];
          const initialPassword =
            body.password?.trim() || crypto.randomBytes(12).toString('base64url');
          const passwordHash = hashPassword(initialPassword);
          snap.staff.push({
            id: `stf_${crypto.randomBytes(3).toString('hex')}`,
            name: body.name.trim(),
            email: cleanEmail,
            role: body.role,
            roleLabel,
            mfaEnabled: true,
            lastLogin: 'Pending',
            status: 'Active',
            passwordHash,
          } as any);
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Added staff member',
            `${cleanEmail} (${roleLabel})`,
            ipAddress,
            'Success',
            { role: body.role, roleLabel },
          );
          message = `Staff account created for ${body.name}`;
          break;
        }

        case 'staff.updateRole': {
          if (!STAFF_ROLES.includes(body.role)) {
            throw new Error('Invalid staff role');
          }
          if (!session.role || !roleAtLeast(session.role, body.role)) {
            throw new Error(
              'Cannot assign a role higher than your own',
            );
          }
          const member = snap.staff.find((s) => s.id === body.staffId);
          if (!member) throw new Error('Staff member not found');
          member.role = body.role;
          member.roleLabel = body.roleLabel || ROLE_LABELS[body.role];
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Updated staff role',
            `${member.email} -> ${member.roleLabel}`,
            ipAddress,
            'Success',
            { role: member.role, roleLabel: member.roleLabel },
          );
          message = `Role updated for ${member.name} (${member.roleLabel})`;
          break;
        }

        case 'staff.toggleStatus': {
          const member = snap.staff.find((s) => s.id === body.staffId);
          if (!member) throw new Error('Staff member not found');
          if (member.email.toLowerCase() === session.email.toLowerCase()) {
            throw new Error('You cannot suspend your own account');
          }
          member.status = body.status;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            `Staff status -> ${body.status}`,
            member.email,
            ipAddress,
            'Success',
            { status: body.status },
          );
          message = `${member.name} set to ${body.status}`;
          break;
        }

        case 'settings.save': {
          snap.settings.companyName = body.companyName.trim();
          if (body.websiteUrl !== undefined)
            snap.settings.websiteUrl = body.websiteUrl.trim();
          snap.settings.supportEmail = body.supportEmail.trim();
          if (body.businessAddress !== undefined)
            snap.settings.businessAddress = body.businessAddress.trim();
          if (body.defaultLanguage !== undefined)
            snap.settings.defaultLanguage = body.defaultLanguage.trim();
          if (body.currency !== undefined)
            snap.settings.currency = body.currency.trim();
          if (body.dateFormat !== undefined)
            snap.settings.dateFormat = body.dateFormat.trim();
          if (body.timeZone !== undefined)
            snap.settings.timeZone = body.timeZone.trim();
          if (body.invoicePrefix !== undefined)
            snap.settings.invoicePrefix = body.invoicePrefix.trim();
          snap.settings.gracePeriodDays = Number(body.gracePeriodDays) || 7;
          if (body.requireAdminMfa !== undefined)
            snap.settings.requireAdminMfa = Boolean(body.requireAdminMfa);
          if (body.sessionTimeoutHours !== undefined)
            snap.settings.sessionTimeoutHours =
              Number(body.sessionTimeoutHours) || 12;
          snap.settings.maintenanceMode = Boolean(body.maintenanceMode);
          if (body.maintenanceMessage !== undefined)
            snap.settings.maintenanceMessage = body.maintenanceMessage.trim();
          if (body.backupSchedule !== undefined)
            snap.settings.backupSchedule = body.backupSchedule.trim();
          if (body.backupRetentionDays !== undefined)
            snap.settings.backupRetentionDays =
              Number(body.backupRetentionDays) || 30;
          snap.auditLogs = appendAudit(
            snap,
            staffId,
            actor,
            'Updated system settings',
            'Global Settings',
            ipAddress,
            'Success',
            { companyName: body.companyName, maintenanceMode: body.maintenanceMode, gracePeriodDays: body.gracePeriodDays },
          );
          message = 'System settings saved';
          break;
        }
      }

      await this.adminRepository.saveSnapshot(snap);
      return { ok: true, message, snapshot: snap };
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'Operation failed';
      // Record the failure in audit log before throwing
      snap.auditLogs = appendAudit(
        snap,
        staffId,
        actor,
        body.action,
        'Action Execution',
        ipAddress,
        'Failed',
        { error: errorMessage },
      );
      await this.adminRepository.saveSnapshot(snap);
      throw new HttpException(errorMessage, 400);
    }
  }
}
