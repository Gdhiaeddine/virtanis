import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PortalService } from './portal.service.js';
import { renderBilingualEmail } from '../lib/email-templates.js';

vi.mock('../lib/mailer.js', () => ({
  sendPaymentReceiptEmail: vi.fn().mockResolvedValue(undefined),
  sendTicketNotificationEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('Security: Cross-customer isolation & XSS escaping', () => {
  let portalRepository: {
    getSnapshot: ReturnType<typeof vi.fn>;
    saveSnapshot: ReturnType<typeof vi.fn>;
    mutateSnapshot: ReturnType<typeof vi.fn>;
  };
  let service: PortalService;

  const customerBSession = {
    userId: 'usr_attacker_b',
    email: 'b@example.dz',
    role: 'customer' as const,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };

  const victimSnapshot = {
    user: { id: 'usr_victim_a', fullName: 'Victim A', email: 'a@example.dz' },
    hosting: [
      {
        id: 'hst_victim_1',
        userId: 'usr_victim_a',
        username: 'victima',
        primaryDomain: 'victima.dz',
        planName: 'Pro',
        mailboxesUsed: 0,
        databasesUsed: 0,
      },
    ],
    domains: [{ id: 'dom_victim_1', userId: 'usr_victim_a', name: 'victima.dz' }],
    tickets: [
      {
        id: 'tkt_victim_1',
        userId: 'usr_victim_a',
        ticketNumber: 'TKT-1001',
        subject: 'Private issue',
        status: 'Open',
        messages: [],
      },
    ],
    mailboxes: [],
    databases: [],
    dnsRecords: [],
    activities: [],
    notifications: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    portalRepository = {
      getSnapshot: vi.fn().mockResolvedValue(structuredClone(victimSnapshot)),
      saveSnapshot: vi.fn().mockResolvedValue(undefined),
      mutateSnapshot: vi.fn(async (_userId: string, _email: string, mutator: (s: any) => Promise<any>) => {
        return mutator(structuredClone(victimSnapshot));
      }),
    };

    service = new PortalService(
      portalRepository as any,
      {} as any,
      {} as any,
      {} as any,
      { orm: { HostingProvider: { where: vi.fn(() => ({ all: vi.fn().mockResolvedValue([]) })) } } } as any,
      { getDefaultProviderId: vi.fn().mockResolvedValue(1) } as any,
      { run: vi.fn() } as any,
    );
  });

  it('blocks Customer B from creating a mailbox on Customer A hosting', async () => {
    await expect(
      service.executeAction(customerBSession, {
        action: 'hosting.createMailbox',
        hostingId: 'hst_victim_1',
        localPart: 'hacked',
        quotaMb: 1024,
      } as any),
    ).rejects.toThrow('Hosting service not found');
    expect(portalRepository.saveSnapshot).not.toHaveBeenCalled();
  });

  it('blocks Customer B from requesting cancellation on Customer A hosting', async () => {
    await expect(
      service.executeAction(customerBSession, {
        action: 'hosting.requestCancellation',
        hostingId: 'hst_victim_1',
        reason: 'Malicious cancel',
      } as any),
    ).rejects.toThrow('Hosting service not found');
  });

  it('blocks Customer B from adding DNS records to Customer A domain', async () => {
    await expect(
      service.executeAction(customerBSession, {
        action: 'dns.add',
        domainId: 'dom_victim_1',
        type: 'A',
        name: '@',
        value: '198.51.100.99',
        ttl: 300,
      } as any),
    ).rejects.toThrow('Domain not found');
  });

  it('blocks Customer B from closing Customer A support ticket', async () => {
    await expect(
      service.executeAction(customerBSession, {
        action: 'ticket.close',
        ticketId: 'tkt_victim_1',
      } as any),
    ).rejects.toThrow('Ticket not found');
  });

  it('HTML-escapes XSS payloads in rendered bilingual transactional emails', () => {
    const rendered = renderBilingualEmail('welcome', {
      locale: 'en',
      customerName: '<script>alert("xss")</script>',
      portalUrl: 'https://virtanis.net/dashboard',
    });

    expect(rendered.html).not.toContain('<script>alert("xss")</script>');
    expect(rendered.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });
});
