import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminService } from './admin.service.js';

vi.mock('../lib/mailer.js', () => ({
  sendInvoiceEmail: vi.fn().mockResolvedValue(undefined),
  sendPaymentDecisionEmail: vi.fn().mockResolvedValue(undefined),
  sendPaymentReceiptEmail: vi.fn().mockResolvedValue(undefined),
  sendTicketNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendBilingualTemplateEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('AdminService manual payment verification & billing actions', () => {
  let adminRepository: {
    getSnapshot: ReturnType<typeof vi.fn>;
    saveSnapshot: ReturnType<typeof vi.fn>;
  };
  let provisioningEnqueuer: {
    prepareInTransaction: ReturnType<typeof vi.fn>;
    enqueuePrepared: ReturnType<typeof vi.fn>;
  };
  let prisma: {
    orm: Record<string, any>;
    db: { transaction: ReturnType<typeof vi.fn> };
    transaction: ReturnType<typeof vi.fn>;
  };
  let service: AdminService;

  const staffSession = {
    userId: '1',
    email: 'admin@virtanis.dz',
    role: 'super_admin' as const,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };

  function makeSnapshot() {
    return {
      settings: { requireAdminMfa: false },
      staff: [{ id: '1', email: 'admin@virtanis.dz', name: 'Super Admin', role: 'super_admin', active: true, mfaEnabled: false }],
      auditLogs: [],
      notifications: [],
      customers: [{ id: 'cust_1', name: 'Yacine K.', email: 'yacine@example.dz', status: 'Active' }],
      orders: [
        {
          id: 'ord_rec_1',
          orderId: 'VRT-1001',
          customerId: 'cust_1',
          customerName: 'Yacine K.',
          product: 'Start Hosting',
          domain: 'yacine.dz',
          status: 'PendingVerification',
          paymentStatus: 'PendingVerification',
          amountDzd: 4500,
        },
      ],
      invoices: [
        {
          id: 'inv_1',
          invoiceNumber: 'INV-1001',
          customerId: 'cust_1',
          orderId: 'VRT-1001',
          description: 'Start Hosting',
          amountDzd: 4500,
          status: 'Unpaid',
        },
      ],
      verifications: [
        {
          id: 'ver_1',
          orderId: 'VRT-1001',
          invoiceId: 'inv_1',
          customerId: 'cust_1',
          customerName: 'Yacine K.',
          paymentMethod: 'BaridiMob',
          reference: 'BM-998877',
          receiptFile: 'receipt.jpg',
          amountDzd: 4500,
          status: 'Pending',
        },
      ],
      transactions: [],
      services: [],
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    const snap = makeSnapshot();
    adminRepository = {
      getSnapshot: vi.fn().mockResolvedValue(snap),
      saveSnapshot: vi.fn().mockResolvedValue(undefined),
    };
    provisioningEnqueuer = {
      prepareInTransaction: vi.fn().mockResolvedValue({ jobId: 'job_1' }),
      enqueuePrepared: vi.fn().mockResolvedValue(undefined),
    };
    const txOrm = {
      Order: {
        where: vi.fn(() => ({
          first: vi.fn().mockResolvedValue({ id: 101, orderId: 'VRT-1001', status: 'Pending_Payment' }),
          update: vi.fn().mockResolvedValue(undefined),
        })),
      },
      PaymentVerificationItem: {
        where: vi.fn(() => ({
          first: vi.fn().mockResolvedValue({ id: 201, externalId: 'ver_1' }),
          update: vi.fn().mockResolvedValue(undefined),
        })),
      },
      Payment: {
        where: vi.fn(() => ({
          all: vi.fn().mockResolvedValue([]),
          update: vi.fn().mockResolvedValue(undefined),
        })),
      },
      ProvisioningJob: {
        where: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null) })),
        create: vi.fn(),
      },
    };
    prisma = {
      orm: {
        StaffMember: { where: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null) })) },
        Order: txOrm.Order,
        PaymentVerification: { where: vi.fn(() => ({ update: vi.fn() })) },
        ProvisioningJob: txOrm.ProvisioningJob,
        AdminAuditLog: { where: vi.fn(() => ({ orderBy: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null) })) })), create: vi.fn() },
      },
      db: {
        transaction: vi.fn(async (cb: (tx: any) => Promise<any>) => cb({ orm: txOrm })),
      },
      transaction: vi.fn(async (cb: (tx: any) => Promise<any>) => cb({ orm: txOrm })),
    };

    service = new AdminService(
      adminRepository as any,
      provisioningEnqueuer as any,
      prisma as any,
    );
  });

  it('approves a valid manual payment verification and marks verification Approved', async () => {
    const res = await service.executeAction(staffSession, {
      action: 'payment.approve',
      verificationId: 'ver_1',
      reviewNotes: 'Confirmed on BaridiMob statement',
    } as any);

    expect(res.ok).toBe(true);
    expect(adminRepository.saveSnapshot).toHaveBeenCalledTimes(1);
    const saved = adminRepository.saveSnapshot.mock.calls[0][0];
    expect(saved.verifications[0].status).toBe('Approved');
    expect(saved.auditLogs.length).toBeGreaterThan(0);
  });

  it('rejects a manual payment verification with a reason', async () => {
    const res = await service.executeAction(staffSession, {
      action: 'payment.reject',
      verificationId: 'ver_1',
      reviewNotes: 'Reference not found',
    } as any);

    expect(res.ok).toBe(true);
    const saved = adminRepository.saveSnapshot.mock.calls[0][0];
    expect(saved.verifications[0].status).toBe('Rejected');
    expect(saved.verifications[0].reviewNotes).toBe('Reference not found');
  });

  it('creates a new invoice for a customer', async () => {
    const res = await service.executeAction(staffSession, {
      action: 'invoice.create',
      customerId: 'cust_1',
      description: 'Custom Migration Fee',
      amountDzd: 3000,
      dueDate: '2027-01-15',
    } as any);

    expect(res.ok).toBe(true);
    const saved = adminRepository.saveSnapshot.mock.calls[0][0];
    expect(saved.invoices.length).toBe(2);
    expect(saved.invoices[0].amountDzd).toBe(3000);
    expect(saved.invoices[0].status).toBe('Unpaid');
  });
});
