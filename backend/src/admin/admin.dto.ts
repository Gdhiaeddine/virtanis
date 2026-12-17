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
  | { action: 'payment.approve'; verificationId: string }
  | { action: 'payment.reject'; verificationId: string }
  | {
      action: 'order.create';
      customerId: string;
      product: string;
      domain: string;
      amountDzd: number;
    }
  | { action: 'order.retryProvision'; orderId: string }
  | {
      action: 'invoice.create';
      customerId: string;
      description: string;
      amountDzd: number;
    }
  | { action: 'invoice.markPaid'; invoiceId: string; evidence: string }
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
      billingPeriod: 'year' | 'month';
      providerName: string;
      specsSummary: string;
    }
  | { action: 'product.toggle'; productId: string }
  | {
      action: 'coupon.create';
      code: string;
      discountType: 'Percentage' | 'Fixed DZD';
      discountValue: number;
      maxUses: number;
    }
  | { action: 'provider.test'; providerId: string }
  | { action: 'server.toggleMaintenance'; serverId: string }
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
  | {
      action: 'staff.create';
      name: string;
      email: string;
      role: UserRole;
      roleLabel: string;
    }
  | {
      action: 'settings.save';
      companyName: string;
      supportEmail: string;
      gracePeriodDays: number;
      maintenanceMode: boolean;
    };

/**
 * Every admin action may carry a fresh TOTP code for step-up verification
 * on sensitive operations.
 */
export type AdminAction = AdminActionPayload & { totpCode?: string };
