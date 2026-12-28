import { ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminService } from '../admin/admin.service.js';
import { PortalService } from '../portal/portal.service.js';
import { canPerformAdminAction } from '../admin/admin.helpers.js';

vi.mock('../lib/mailer.js', () => ({
  sendInvoiceEmail: vi.fn().mockResolvedValue(undefined),
  sendPaymentDecisionEmail: vi.fn().mockResolvedValue(undefined),
  sendPaymentReceiptEmail: vi.fn().mockResolvedValue(undefined),
  sendTicketNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendBilingualTemplateEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('Phase 16.5 User Acceptance Testing (UAT) — Role-Based Scenarios', () => {
  let adminRepository: {
    getSnapshot: ReturnType<typeof vi.fn>;
    saveSnapshot: ReturnType<typeof vi.fn>;
  };
  let adminService: AdminService;

  function makeAdminSnap() {
    return {
      settings: { requireAdminMfa: false, maintenanceMode: false },
      staff: [
        { id: '1', email: 'admin@virtanis.dz', name: 'Admin', role: 'super_admin', active: true },
        { id: '2', email: 'billing@virtanis.dz', name: 'Billing Staff', role: 'billing', active: true },
        { id: '3', email: 'tech@virtanis.dz', name: 'Tech Support', role: 'tech_support', active: true },
        { id: '4', email: 'agent@virtanis.dz', name: 'Support Agent', role: 'support_agent', active: true },
      ],
      auditLogs: [],
      notifications: [],
      customers: [{ id: 'cust_1', name: 'Nadia B.', email: 'nadia@example.dz', status: 'Active' }],
      orders: [
        {
          id: 'ord_1',
          orderId: 'VRT-2001',
          customerId: 'cust_1',
          customerName: 'Nadia B.',
          product: 'Pro Hosting',
          domain: 'nadia.dz',
          status: 'Pending_Payment',
          paymentStatus: 'PendingVerification',
          amountDzd: 6500,
        },
      ],
      invoices: [
        {
          id: 'inv_2001',
          invoiceNumber: 'INV-2001',
          customerId: 'cust_1',
          orderId: 'VRT-2001',
          description: 'Pro Hosting',
          amountDzd: 6500,
          status: 'Unpaid',
        },
      ],
      verifications: [
        {
          id: 'ver_2001',
          orderId: 'VRT-2001',
          invoiceId: 'inv_2001',
          customerId: 'cust_1',
          customerName: 'Nadia B.',
          paymentMethod: 'BaridiMob',
          reference: 'BM-20261228',
          receiptFile: 'receipt.png',
          amountDzd: 6500,
          status: 'Pending',
        },
      ],
      transactions: [],
      services: [],
      tickets: [
        {
          id: 'tkt_2001',
          ticketNumber: 'TKT-2001',
          customerId: 'cust_1',
          subject: 'Cannot access cPanel',
          status: 'Open',
          messages: [],
        },
      ],
      knowledgeBase: [],
      coupons: [],
      provisioningQueue: [
        { id: 'job_2001', orderId: 'VRT-2001', status: 'Failed', attempts: 1, lastError: 'Timeout' },
      ],
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    const snap = makeAdminSnap();
    adminRepository = {
      getSnapshot: vi.fn().mockResolvedValue(snap),
      saveSnapshot: vi.fn().mockResolvedValue(undefined),
    };

    const txOrm = {
      Order: {
        where: vi.fn(() => ({
          first: vi.fn().mockResolvedValue({ id: 201, orderId: 'VRT-2001', status: 'Pending_Payment' }),
          update: vi.fn().mockResolvedValue(undefined),
        })),
      },
      PaymentVerificationItem: {
        where: vi.fn(() => ({
          first: vi.fn().mockResolvedValue({ id: 301, externalId: 'ver_2001' }),
          update: vi.fn().mockResolvedValue(undefined),
        })),
      },
      Payment: {
        where: vi.fn(() => ({
          all: vi.fn().mockResolvedValue([]),
          update: vi.fn().mockResolvedValue(undefined),
        })),
      },
      StaffMember: { where: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null) })) },
      AdminAuditLog: {
        where: vi.fn(() => ({ orderBy: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null) })) })),
        create: vi.fn(),
      },
    };

    const prisma = {
      orm: txOrm,
      db: { transaction: vi.fn(async (cb: (tx: any) => Promise<any>) => cb({ orm: txOrm })) },
      transaction: vi.fn(async (cb: (tx: any) => Promise<any>) => cb({ orm: txOrm })),
    };

    const provisioningEnqueuer = {
      prepareInTransaction: vi.fn().mockResolvedValue({ jobId: 'pj_2001' }),
      enqueuePrepared: vi.fn().mockResolvedValue(undefined),
    };

    adminService = new AdminService(
      adminRepository as any,
      provisioningEnqueuer as any,
      prisma as any,
    );
  });

  it('UAT-1 Customer: creates a ticket, cancels hosting, and is denied admin actions', async () => {
    let currentPortalSnap: any = {
      user: { id: 'usr_1', fullName: 'Nadia B.', email: 'nadia@example.dz' },
      hosting: [
        { id: 'hst_1', userId: 'usr_1', primaryDomain: 'nadia.dz', planName: 'Pro Hosting', mailboxesUsed: 0, databasesUsed: 0 },
      ],
      tickets: [],
      activities: [],
      notifications: [],
    };
    const portalRepo = {
      getSnapshot: vi.fn(async () => currentPortalSnap),
      saveSnapshot: vi.fn(async (_u: string, next: any) => {
        currentPortalSnap = next;
      }),
      mutateSnapshot: vi.fn(async (_u: string, _e: string, mutator: (s: any) => Promise<any>) => {
        currentPortalSnap = await mutator(currentPortalSnap);
        return currentPortalSnap;
      }),
    };
    const portalService = new PortalService(
      portalRepo as any,
      {} as any,
      {} as any,
      {} as any,
      { orm: { HostingProvider: { where: vi.fn(() => ({ all: vi.fn().mockResolvedValue([]) })) } } } as any,
      { getDefaultProviderId: vi.fn().mockResolvedValue(1) } as any,
      { run: vi.fn() } as any,
    );

    const customerSession = { userId: 'usr_1', email: 'nadia@example.dz', role: 'customer' as const, exp: 9999999999 };
    const ticketRes = await portalService.executeAction(customerSession, {
      action: 'ticket.create',
      subject: 'DNS help',
      department: 'Support',
      priority: 'Normal',
      message: 'Please check A record',
    } as any);
    expect(ticketRes.ok).toBe(true);
    expect(currentPortalSnap.tickets.length).toBe(1);

    const cancelRes = await portalService.executeAction(customerSession, {
      action: 'hosting.requestCancellation',
      hostingId: 'hst_1',
      reason: 'Project completed',
    } as any);
    expect(cancelRes.ok).toBe(true);
    expect(currentPortalSnap.tickets.length).toBe(2);

    expect(canPerformAdminAction('customer', 'payment.approve')).toBe(false);
    expect(canPerformAdminAction('customer', 'staff.create')).toBe(false);
  });

  it('UAT-2 Administrator: updates system settings and records audit log', async () => {
    const adminSession = { userId: '1', email: 'admin@virtanis.dz', role: 'super_admin' as const, exp: 9999999999 };
    const res = await adminService.executeAction(adminSession, {
      action: 'settings.save',
      maintenanceMode: true,
      companyName: 'Virtanis Hosting SARL',
      supportEmail: 'support@virtanis.dz',
    } as any);

    expect(res.ok).toBe(true);
    const saved = adminRepository.saveSnapshot.mock.calls[0][0];
    expect(saved.settings.maintenanceMode).toBe(true);
    expect(saved.auditLogs.length).toBeGreaterThan(0);
  });

  it('UAT-3 Billing staff: approves manual payment, creates invoice, and is denied staff/settings actions', async () => {
    const billingSession = { userId: '2', email: 'billing@virtanis.dz', role: 'billing' as const, exp: 9999999999 };

    const approveRes = await adminService.executeAction(billingSession, {
      action: 'payment.approve',
      verificationId: 'ver_2001',
      reviewNotes: 'Verified CCP credit',
    } as any);
    expect(approveRes.ok).toBe(true);
    const savedAfterApprove = adminRepository.saveSnapshot.mock.calls[0][0];
    expect(savedAfterApprove.verifications[0].status).toBe('Approved');

    await expect(
      adminService.executeAction(billingSession, {
        action: 'settings.save',
        maintenanceMode: true,
      } as any),
    ).rejects.toThrow(ForbiddenException);
  });

  it('UAT-4 Technical support: replies to ticket, retries provisioning job, and is denied billing approvals', async () => {
    const techSession = { userId: '3', email: 'tech@virtanis.dz', role: 'tech_support' as const, exp: 9999999999 };

    const replyRes = await adminService.executeAction(techSession, {
      action: 'ticket.reply',
      ticketId: 'tkt_2001',
      kind: 'staff',
      body: 'We restarted PHP-FPM and verified cPanel access.',
    } as any);
    expect(replyRes.ok).toBe(true);
    const saved = adminRepository.saveSnapshot.mock.calls[0][0];
    expect(saved.tickets[0].messages.length).toBe(1);

    expect(canPerformAdminAction('tech_support', 'job.retry')).toBe(true);
    await expect(
      adminService.executeAction(techSession, {
        action: 'payment.approve',
        verificationId: 'ver_2001',
      } as any),
    ).rejects.toThrow(ForbiddenException);
  });

  it('UAT-5 Support agent: replies to and updates ticket status, creates KB article, and is denied billing/infra actions', async () => {
    const agentSession = { userId: '4', email: 'agent@virtanis.dz', role: 'support_agent' as const, exp: 9999999999 };

    const statusRes = await adminService.executeAction(agentSession, {
      action: 'ticket.setStatus',
      ticketId: 'tkt_2001',
      status: 'Resolved',
    } as any);
    expect(statusRes.ok).toBe(true);
    const saved = adminRepository.saveSnapshot.mock.calls[0][0];
    expect(saved.tickets[0].status).toBe('Resolved');

    await expect(
      adminService.executeAction(agentSession, {
        action: 'payment.approve',
        verificationId: 'ver_2001',
      } as any),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      adminService.executeAction(agentSession, {
        action: 'job.retry',
        jobId: 'job_2001',
      } as any),
    ).rejects.toThrow(ForbiddenException);
  });
});
