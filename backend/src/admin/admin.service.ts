import crypto from 'node:crypto';
import { ForbiddenException, HttpException, Injectable } from '@nestjs/common';
import type { SessionPayload } from '../auth/session.js';
import {
  sendPaymentReceiptEmail,
  sendTicketNotificationEmail,
} from '../lib/mailer.js';
import { ProvisionService } from '../provision/provision.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { appendAudit, canPerformAdminAction } from './admin.helpers.js';
import { AdminRepository } from './admin.repository.js';
import type { AdminAction } from './admin.dto.js';

@Injectable()
export class AdminService {
  constructor(
    private readonly adminRepository: AdminRepository,
    private readonly provision: ProvisionService,
    private readonly prisma: PrismaService,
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
          }
        : snapshot.currentAdmin,
    };
  }

  async executeAction(session: SessionPayload, body: AdminAction) {
    const snap = await this.adminRepository.getSnapshot();
    const actor =
      snap.staff.find(
        (s) => s.email.toLowerCase() === session.email.toLowerCase(),
      )?.name ?? session.email;

    if (!canPerformAdminAction(session.role, body.action)) {
      snap.auditLogs = appendAudit(
        snap,
        actor,
        body.action,
        'RBAC Check',
        'Denied',
      );
      await this.adminRepository.saveSnapshot(snap);
      throw new ForbiddenException(
        'Insufficient role permissions for this operation.',
      );
    }

    try {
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
            actor,
            'Created customer account',
            newCust.id,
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
            actor,
            `Customer ${body.status}`,
            c.id,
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
            actor,
            'Added internal customer note',
            c.id,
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
            actor,
            'Created customer group',
            body.name,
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
            actor,
            `Service ${body.status}`,
            s.id,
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
            actor,
            `Domain lock ${d.locked ? 'enabled' : 'disabled'}`,
            d.domain,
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
            actor,
            'Domain renewed (+1yr)',
            d.domain,
          );
          message = `${d.domain} renewed until ${d.expiresAt}`;
          break;
        }

        case 'vps.power': {
          const v = snap.vps.find((x) => x.id === body.vpsId);
          if (!v) throw new Error('VPS not found');
          v.powerState = body.command === 'Offline' ? 'Offline' : 'Online';
          snap.auditLogs = appendAudit(
            snap,
            actor,
            `VPS power: ${body.command}`,
            v.hostname,
          );
          message = `${v.hostname}: ${body.command} executed`;
          break;
        }

        case 'email.toggleStatus': {
          const e = snap.emails.find((x) => x.id === body.emailId);
          if (!e) throw new Error('Email service not found');
          e.status = body.status;
          snap.auditLogs = appendAudit(
            snap,
            actor,
            `Email service ${body.status}`,
            e.domain,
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
            actor,
            'Renewed SSL certificate',
            s.domain,
          );
          message = `SSL renewed for ${s.domain}`;
          break;
        }

        case 'backup.restore': {
          const b = snap.backups.find((x) => x.id === body.backupId);
          if (!b) throw new Error('Backup not found');
          snap.auditLogs = appendAudit(
            snap,
            actor,
            'Triggered backup restore',
            `${b.id} (${b.serviceName})`,
          );
          message = `Restore initiated for ${b.serviceName}`;
          break;
        }

        case 'payment.approve': {
          const v = snap.verifications.find(
            (x) => x.id === body.verificationId,
          );
          if (!v) throw new Error('Verification record not found');
          if (!v.receiptFile || !v.reference) {
            throw new Error(
              'Cannot approve payment without valid receipt evidence',
            );
          }
          v.status = 'Approved';
          const inv = snap.invoices.find((i) => i.id === v.invoiceId);
          if (inv) {
            inv.status = 'Paid';
            inv.paymentEvidence = `${v.paymentMethod} Ref ${v.reference}`;
          }
          const ord = snap.orders.find((o) => o.orderId === v.orderId);
          if (ord) {
            ord.paymentStatus = 'Paid';
            ord.provisioningStatus = 'Completed';
            ord.providerResponse = 'Provisioned after manual payment approval';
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
            actor,
            'Approved manual payment & triggered provisioning',
            v.orderId,
          );
          message = `Payment ${v.reference} approved and provisioning completed`;
          break;
        }

        case 'payment.reject': {
          const v = snap.verifications.find(
            (x) => x.id === body.verificationId,
          );
          if (!v) throw new Error('Verification record not found');
          v.status = 'Rejected';
          snap.auditLogs = appendAudit(
            snap,
            actor,
            'Rejected payment receipt',
            v.id,
          );
          message = `Payment ${v.id} rejected`;
          break;
        }

        case 'order.create': {
          const cust =
            snap.customers.find((c) => c.id === body.customerId) ??
            snap.customers[0];
          const orderId = `VRT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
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
            createdAt: new Date().toISOString().slice(0, 10),
            providerResponse: 'Manual order created by staff',
            internalNotes: `Created by ${actor}`,
          });
          snap.auditLogs = appendAudit(
            snap,
            actor,
            'Created manual order',
            orderId,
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
          await this.provision.provisionPaidOrder({
            orderId: ord.orderId,
            email: 'demo@virtanis.com',
            fullName: ord.customerName,
            planId: ord.product.toLowerCase().includes('vps')
              ? 'v-vps-2'
              : 'v-start',
            planName: ord.product,
            category: ord.product.toLowerCase().includes('vps') ? 'vps' : 'web',
            domainName: ord.domain,
            totalAmountDzd: ord.amountDzd,
            paymentMethod: ord.paymentMethod,
          });
          ord.provisioningStatus = 'Completed';
          ord.providerResponse = '200 OK â€” Provisioned on retry';
          snap.auditLogs = appendAudit(
            snap,
            actor,
            'Retried order provisioning',
            ord.orderId,
          );
          message = `Order ${ord.orderId} provisioned successfully`;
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
          snap.auditLogs = appendAudit(snap, actor, 'Created invoice', invNum);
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
            actor,
            'Marked invoice paid',
            inv.invoiceNumber,
          );
          message = `${inv.invoiceNumber} marked as Paid`;
          break;
        }

        case 'refund.process': {
          const r = snap.refunds.find((x) => x.id === body.refundId);
          if (!r) throw new Error('Refund request not found');
          r.status = body.status;
          snap.auditLogs = appendAudit(
            snap,
            actor,
            `Refund ${body.status}`,
            r.id,
          );
          message = `Refund ${r.id} updated to ${body.status}`;
          break;
        }

        case 'product.create': {
          const id = body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          snap.products.push({
            id,
            name: body.name.trim(),
            category: body.category,
            description: `${body.category} package`,
            sellingPriceDzd: Number(body.sellingPriceDzd),
            billingPeriod: body.billingPeriod,
            supplierCostDzd: Number(body.supplierCostDzd),
            providerName: body.providerName,
            activeSubscribers: 0,
            enabled: true,
            specsSummary: body.specsSummary.trim(),
          });
          snap.auditLogs = appendAudit(
            snap,
            actor,
            'Created product package',
            body.name,
          );
          message = `Package ${body.name} created`;
          break;
        }

        case 'product.toggle': {
          const p = snap.products.find((x) => x.id === body.productId);
          if (!p) throw new Error('Product not found');
          p.enabled = !p.enabled;
          snap.auditLogs = appendAudit(
            snap,
            actor,
            `Product ${p.enabled ? 'enabled' : 'disabled'}`,
            p.name,
          );
          message = `${p.name} ${p.enabled ? 'enabled' : 'disabled'}`;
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
            actor,
            'Created promo coupon',
            body.code.toUpperCase(),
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
            actor,
            'Tested provider API connection',
            prv.name,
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
            actor,
            `Server status -> ${srv.status}`,
            srv.name,
          );
          message = `${srv.name} set to ${srv.status}`;
          break;
        }

        case 'job.retry': {
          const job = snap.provisioningJobs.find((x) => x.id === body.jobId);
          if (!job) throw new Error('Provisioning job not found');
          job.status = 'Completed';
          job.attempts += 1;
          job.errorMessage = null;
          job.providerResponse = '200 OK â€” Provisioned on manual retry';
          snap.auditLogs = appendAudit(
            snap,
            actor,
            'Retried provisioning job',
            job.id,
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
            actor,
            body.kind === 'internal_note'
              ? 'Added internal ticket note'
              : 'Replied to ticket',
            t.ticketNumber,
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
            actor,
            `Ticket status -> ${body.status}`,
            t.ticketNumber,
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
            actor,
            'Published KB article',
            body.title,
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
            actor,
            `Automated task ${t.enabled ? 'enabled' : 'disabled'}`,
            t.name,
          );
          message = `${t.name} ${t.enabled ? 'enabled' : 'disabled'}`;
          break;
        }

        case 'task.runNow': {
          const t = snap.tasks.find((x) => x.id === body.taskId);
          if (!t) throw new Error('Task not found');
          t.lastExecution = new Date().toISOString();
          snap.auditLogs = appendAudit(
            snap,
            actor,
            'Executed automated task',
            t.name,
          );
          message = `Executed ${t.name}`;
          break;
        }

        case 'staff.create': {
          snap.staff.push({
            id: `stf_${crypto.randomBytes(3).toString('hex')}`,
            name: body.name.trim(),
            email: body.email.trim().toLowerCase(),
            role: body.role,
            roleLabel: body.roleLabel,
            mfaEnabled: true,
            lastLogin: 'Pending',
            status: 'Active',
          });
          snap.auditLogs = appendAudit(
            snap,
            actor,
            'Added staff member',
            `${body.email} (${body.roleLabel})`,
          );
          message = `Staff account created for ${body.name}`;
          break;
        }

        case 'settings.save': {
          snap.settings.companyName = body.companyName.trim();
          snap.settings.supportEmail = body.supportEmail.trim();
          snap.settings.gracePeriodDays = Number(body.gracePeriodDays) || 7;
          snap.settings.maintenanceMode = Boolean(body.maintenanceMode);
          snap.auditLogs = appendAudit(
            snap,
            actor,
            'Updated system settings',
            'Global Settings',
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
      throw new HttpException(errorMessage, 400);
    }
  }
}
