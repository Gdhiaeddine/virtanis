import { describe, expect, it, vi } from 'vitest';

import { DomainExpirationService } from './domain-expiration.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

type Row = Record<string, any>;

interface Table {
  rows: Row[];
  where(filter: Row): {
    first(): Promise<Row | null>;
    all(): Promise<Row[]>;
    update(data: Row): Promise<void>;
    create(data: Row): Promise<Row>;
  };
}

function makeTable(seed: Row[] = []): Table {
  let seq = seed.length;
  return {
    rows: seed,
    where(filter) {
      const match = (row: Row) =>
        Object.entries(filter).every(([k, v]) => row[k] === v);
      return {
        first: async () => seed.find(match) ?? null,
        all: async () => seed.filter(match),
        update: async (data) => {
          for (const row of seed.filter(match)) Object.assign(row, data);
        },
      };
    },
    create: async (data: any) => {
      const row = { id: ++seq, ...data };
      seed.push(row);
      return row;
    },
  };
}

function makeHarness(domains: Row[] = [], notices: Row[] = []) {
  const tables: Record<string, Table> = {
    Domain: makeTable(domains),
    DomainExpirationNotice: makeTable(notices),
  };

  let enqueuedEmails: any[] = [];
  const queueProducer = {
    enqueueEmail: vi.fn(async (job: any) => {
      enqueuedEmails.push(job);
    }),
  } as any;

  const prisma = {
    orm: tables,
  } as unknown as PrismaService;

  const service = new DomainExpirationService(prisma, queueProducer);

  return { service, tables, queueProducer, enqueuedEmails };
}

const now = new Date();
const futureDate = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000); // 10 days
const pastDate = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000); // 5 days ago

const domain10Days = {
  id: 1,
  userId: 7,
  name: 'example',
  tld: '.com',
  registrar: 'test-registrar',
  registrarDomainId: 'reg-123',
  registeredAt: now,
  expiresAt: futureDate,
  autoRenew: true,
  transferLock: true,
  status: 'Active',
  renewalPriceDzd: '2500',
  currency: 'DZD',
  nameservers: ['ns1.virtanis.net', 'ns2.virtanis.net'],
  usingVirtanisNs: true,
  contacts: {
    registrantName: 'Test User',
    registrantEmail: 'user@example.com',
    registrantPhone: '+1234567890',
    organization: '',
    adminEmail: 'user@example.com',
    techEmail: 'user@example.com',
  },
  registrarResponse: null,
  manualProcessing: false,
  documentsRequired: null,
  documentsSubmitted: false,
  idempotencyKey: null,
  transferAuthCode: null,
  transferStatus: null,
  transferRequestedAt: null,
  cancelledAt: null,
  cancellationReason: null,
  isDemo: false,
};

const domainExpired = {
  id: 2,
  userId: 7,
  name: 'expired',
  tld: '.com',
  registrar: 'test-registrar',
  registrarDomainId: 'reg-456',
  registeredAt: now,
  expiresAt: pastDate,
  autoRenew: true,
  transferLock: true,
  status: 'Active',
  renewalPriceDzd: '2500',
  currency: 'DZD',
  nameservers: [],
  usingVirtanisNs: true,
  contacts: {
    registrantName: 'Expired User',
    registrantEmail: 'expired@example.com',
    registrantPhone: '+1234567890',
    organization: '',
    adminEmail: 'expired@example.com',
    techEmail: 'expired@example.com',
  },
  registrarResponse: null,
  manualProcessing: false,
  documentsRequired: null,
  documentsSubmitted: false,
  idempotencyKey: null,
  transferAuthCode: null,
  transferStatus: null,
  transferRequestedAt: null,
  cancelledAt: null,
  cancellationReason: null,
  isDemo: false,
};

describe('DomainExpirationService', () => {
  it('sends expiration notice for domain expiring in 10 days', async () => {
    const { service, tables, enqueuedEmails } = makeHarness([domain10Days]);

    const result = await service.sweepExpirationNotices();

    expect(result.checked).toBe(1);
    expect(result.noticesEnqueued).toBe(1);
    expect(enqueuedEmails).toHaveLength(1);
    expect(enqueuedEmails[0].template).toBe('domain_expiration');
    expect(enqueuedEmails[0].data.noticeType).toBe('15_days'); // 10 days <= 15
    // daysRemaining may be 9 or 10 depending on timing; just check it's positive
    expect(enqueuedEmails[0].data.daysRemaining).toBeGreaterThan(0);
    expect(enqueuedEmails[0].data.daysRemaining).toBeLessThanOrEqual(15);
    expect(enqueuedEmails[0].to).toBe('user@example.com');

    // Notice should be recorded
    const notice = tables.DomainExpirationNotice.rows.find(
      (n) => n.domainId === 1 && n.noticeType === '15_days',
    );
    expect(notice).toBeDefined();
    expect(notice.emailSent).toBe(true);
  });

  it('does not send duplicate notices', async () => {
    const twentyDays = new Date(now.getTime() + 20 * 24 * 60 * 60 * 1000);
    const twentyDayDomain = { ...domain10Days, id: 3, expiresAt: twentyDays };
    const { service, tables, enqueuedEmails } = makeHarness(
      [twentyDayDomain],
      [
        {
          id: 1,
          domainId: 3,
          noticeType: '30_days',
          emailSent: true,
        },
      ],
    );

    const result = await service.sweepExpirationNotices();

    expect(result.noticesEnqueued).toBe(0);
    expect(enqueuedEmails).toHaveLength(0);
  });

  it('marks expired domains and sends expired notice', async () => {
    const { service, tables, enqueuedEmails } = makeHarness([domainExpired]);

    const result = await service.sweepExpirationNotices();

    expect(result.expiredMarked).toBe(1);
    expect(enqueuedEmails).toHaveLength(1);
    expect(enqueuedEmails[0].data.noticeType).toBe('expired');

    // Domain status should be updated to Expired
    const domain = tables.Domain.rows.find((d) => d.id === 2);
    expect(domain.status).toBe('Expired');

    // Notice should be recorded
    const notice = tables.DomainExpirationNotice.rows.find(
      (n) => n.domainId === 2 && n.noticeType === 'expired',
    );
    expect(notice).toBeDefined();
  });

  it('does not send notices for domains far in the future', async () => {
    const farFuture = new Date(now.getTime() + 100 * 24 * 60 * 60 * 1000); // 100 days
    const farDomain = { ...domain10Days, id: 3, expiresAt: farFuture };
    const { service, enqueuedEmails } = makeHarness([farDomain]);

    const result = await service.sweepExpirationNotices();

    expect(result.checked).toBe(1);
    expect(result.noticesEnqueued).toBe(0);
    expect(enqueuedEmails).toHaveLength(0);
  });

  it('returns domain expiration notices for a domain', async () => {
    const { service } = makeHarness(
      [domain10Days],
      [
        { id: 1, domainId: 1, noticeType: '15_days', emailSent: true },
        { id: 2, domainId: 1, noticeType: '7_days', emailSent: false },
      ],
    );

    const notices = await service.getDomainNotices('1', 7);

    expect(notices).toHaveLength(2);
    expect(notices[0].domainId).toBe(1);
  });

  it('returns 404 for notices of non-owned domain', async () => {
    const { service } = makeHarness([domain10Days]);

    await expect(
      service.getDomainNotices('1', 999),
    ).rejects.toThrow('Domain not found');
  });
});
