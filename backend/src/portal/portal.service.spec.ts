import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PortalService } from './portal.service.js';

vi.mock('../lib/mailer.js', () => ({
  sendPaymentReceiptEmail: vi.fn().mockResolvedValue(undefined),
  sendTicketNotificationEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('PortalService customer actions (hosting, email, db, dns, ssl, backup, tickets)', () => {
  let portalRepository: {
    getSnapshot: ReturnType<typeof vi.fn>;
    saveSnapshot: ReturnType<typeof vi.fn>;
    mutateSnapshot: ReturnType<typeof vi.fn>;
  };
  let dnsProvider: {
    upsertRecord: ReturnType<typeof vi.fn>;
    deleteRecord: ReturnType<typeof vi.fn>;
  };
  let hostingPanel: {
    syncMailbox: ReturnType<typeof vi.fn>;
    syncDatabase: ReturnType<typeof vi.fn>;
    triggerAutoSsl: ReturnType<typeof vi.fn>;
    requestBackupRestore: ReturnType<typeof vi.fn>;
  };
  let vpsHypervisor: Record<string, any>;
  let prisma: { orm: Record<string, any> };
  let providerRuntime: { getDefaultProviderId: ReturnType<typeof vi.fn> };
  let providerOperations: { run: ReturnType<typeof vi.fn> };
  let service: PortalService;

  const session = {
    userId: 'usr_1',
    email: 'client@example.dz',
    role: 'customer' as const,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };

  function makeSnap() {
    return {
      user: { id: 'usr_1', fullName: 'Client User', email: 'client@example.dz' },
      hosting: [
        {
          id: 'hst_1',
          userId: 'usr_1',
          username: 'clientdz',
          primaryDomain: 'client.dz',
          planName: 'Pro Hosting',
          mailboxesUsed: 0,
          databasesUsed: 0,
        },
      ],
      mailboxes: [],
      databases: [],
      dnsRecords: [],
      sslCertificates: [
        { id: 'ssl_1', userId: 'usr_1', domain: 'client.dz', status: 'Pending' },
      ],
      backups: [
        { id: 'bkp_1', userId: 'usr_1', targetName: 'client.dz', date: '2026-12-27', status: 'Available' },
      ],
      domains: [{ id: 'dom_1', userId: 'usr_1', name: 'client.dz', domain: 'client.dz' }],
      tickets: [],
      activities: [],
      notifications: [],
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    let currentSnap = makeSnap();
    portalRepository = {
      getSnapshot: vi.fn(async () => currentSnap),
      saveSnapshot: vi.fn(async (_userId: string, next: any) => {
        currentSnap = next;
      }),
      mutateSnapshot: vi.fn(async (_userId: string, _email: string, mutator: (snap: any) => Promise<any>) => {
        const next = await mutator(currentSnap);
        currentSnap = next;
        await saveSnapshot(_userId, next);
        return next;
      }),
    };
    const saveSnapshot = portalRepository.saveSnapshot as (_userId: string, next: any) => Promise<void>;
    dnsProvider = {
      upsertRecord: vi.fn().mockResolvedValue({ providerRecordId: 'rec_1' }),
      deleteRecord: vi.fn().mockResolvedValue(undefined),
    };
    hostingPanel = {
      syncMailbox: vi.fn().mockResolvedValue(undefined),
      syncDatabase: vi.fn().mockResolvedValue(undefined),
      triggerAutoSsl: vi.fn().mockResolvedValue({ status: 'Active' }),
      requestBackupRestore: vi.fn().mockResolvedValue({ jobId: 'rst_1' }),
    };
    vpsHypervisor = {};
    prisma = {
      orm: {
        Provider: { where: vi.fn(() => ({ first: vi.fn().mockResolvedValue({ id: 1 }) })) },
        HostingProvider: {
          where: vi.fn(() => ({
            all: vi.fn().mockResolvedValue([
              { id: 1, type: 'Web Hosting Panel', connectionStatus: 'Online' },
              { id: 1, type: 'DNS', connectionStatus: 'Online' },
            ]),
          })),
        },
      },
    };
    providerRuntime = {
      getDefaultProviderId: vi.fn().mockResolvedValue(1),
    };
    providerOperations = {
      run: vi.fn(async (_opts: any, fn: () => Promise<any>) => fn()),
    };

    service = new PortalService(
      portalRepository as any,
      dnsProvider as any,
      hostingPanel as any,
      vpsHypervisor as any,
      prisma as any,
      providerRuntime as any,
      providerOperations as any,
    );
  });

  it('creates a mailbox and increments mailboxesUsed', async () => {
    const res = await service.executeAction(session, {
      action: 'hosting.createMailbox',
      hostingId: 'hst_1',
      localPart: 'contact',
      quotaMb: 2048,
    } as any);

    expect(res.ok).toBe(true);
    expect(hostingPanel.syncMailbox).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ action: 'create', localPart: 'contact', domain: 'client.dz' }),
    );
    const saved = portalRepository.saveSnapshot.mock.calls[0][1];
    expect(saved.mailboxes[0].address).toBe('contact@client.dz');
    expect(saved.hosting[0].mailboxesUsed).toBe(1);
  });

  it('creates a database and increments databasesUsed', async () => {
    const res = await service.executeAction(session, {
      action: 'hosting.createDatabase',
      hostingId: 'hst_1',
      name: 'app_db',
      dbUser: 'app_usr',
    } as any);

    expect(res.ok).toBe(true);
    expect(hostingPanel.syncDatabase).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ action: 'create', dbName: 'clientdz_app_db', username: 'clientdz' }),
    );
    const saved = portalRepository.saveSnapshot.mock.calls[0][1];
    expect(saved.databases.length).toBe(1);
    expect(saved.hosting[0].databasesUsed).toBe(1);
  });

  it('validates and creates a DNS record', async () => {
    const res = await service.executeAction(session, {
      action: 'dns.add',
      domainId: 'dom_1',
      type: 'A',
      name: 'www',
      value: '192.0.2.10',
      ttl: 3600,
    } as any);

    expect(res.ok).toBe(true);
    expect(dnsProvider.upsertRecord).toHaveBeenCalledTimes(1);
  });

  it('submits a hosting cancellation request and creates a billing ticket', async () => {
    const res = await service.executeAction(session, {
      action: 'hosting.requestCancellation',
      hostingId: 'hst_1',
      reason: 'Migrating to VPS',
    } as any);

    expect(res.ok).toBe(true);
    const saved = portalRepository.saveSnapshot.mock.calls[0][1];
    expect(saved.tickets.length).toBe(1);
    expect(saved.tickets[0].subject).toContain('Cancellation request');
  });

  it('creates, replies to, and closes a support ticket', async () => {
    const createRes = await service.executeAction(session, {
      action: 'ticket.create',
      subject: 'Need SSL help',
      department: 'Support',
      priority: 'High',
      message: 'Please check AutoSSL',
    } as any);
    expect(createRes.ok).toBe(true);

    const snapAfterCreate = portalRepository.saveSnapshot.mock.calls[0][1];
    const ticketId = snapAfterCreate.tickets[0].id;
    portalRepository.getSnapshot.mockResolvedValueOnce(snapAfterCreate);

    const replyRes = await service.executeAction(session, {
      action: 'ticket.reply',
      ticketId,
      message: 'Following up on this',
    } as any);
    expect(replyRes.ok).toBe(true);

    const snapAfterReply = portalRepository.saveSnapshot.mock.calls[1][1];
    portalRepository.getSnapshot.mockResolvedValueOnce(snapAfterReply);

    const closeRes = await service.executeAction(session, {
      action: 'ticket.close',
      ticketId,
    } as any);
    expect(closeRes.ok).toBe(true);
    const snapAfterClose = portalRepository.saveSnapshot.mock.calls[2][1];
    expect(snapAfterClose.tickets[0].status).toBe('Closed');
  });
});
