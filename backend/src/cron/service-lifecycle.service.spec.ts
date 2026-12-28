import { describe, expect, it, vi } from 'vitest';
import { Temporal } from 'temporal-polyfill';
import { ServiceLifecycleService } from './service-lifecycle.service.js';

describe('ServiceLifecycleService', () => {
  it('detects upcoming renewals, creates renewal invoice idempotently, and queues reminder', async () => {
    const in3Days = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const createdInvoices: any[] = [];
    const createdJobs: any[] = [];
    const prisma = {
      orm: {
        Invoice: {
          where: vi.fn(() => ({
            all: vi.fn(async () => []),
          })),
          create: vi.fn(async (data: any) => {
            const row = { id: 101, ...data };
            createdInvoices.push(row);
            return row;
          }),
        },
        InvoiceItem: {
          create: vi.fn(async (data: any) => data),
        },
        Subscription: {
          where: vi.fn(() => ({
            all: vi.fn(async () => [
              {
                id: 10,
                uuid: 'sub_10',
                userId: 5,
                category: 'web',
                planName: 'Pro Business',
                domain: 'atlas.dz',
                priceDzd: '5000',
                status: 'Active',
                renewsAt: Temporal.Instant.from(in3Days),
              },
            ]),
          })),
        },
        User: {
          where: vi.fn(() => ({
            first: vi.fn(async () => ({
              id: 5,
              uuid: 'usr_5',
              email: 'client@atlas.dz',
              fullName: 'Amine',
            })),
          })),
        },
        RenewalJob: {
          where: vi.fn(() => ({
            all: vi.fn(async () => createdJobs),
          })),
          create: vi.fn(async (data: any) => {
            createdJobs.push(data);
            return data;
          }),
        },
        AutomatedTask: {
          where: vi.fn(() => ({
            all: vi.fn(async () => []),
          })),
        },
      },
    } as any;

    const queueProducer = {
      scheduleBulkRenewalReminders: vi.fn(async () => {}),
    } as any;

    const service = new ServiceLifecycleService(prisma, queueProducer);
    const first = await service.sweepRenewals();
    expect(first.invoicesCreated).toBe(1);
    expect(first.remindersQueued).toBe(1);
    expect(createdInvoices).toHaveLength(1);
    expect(queueProducer.scheduleBulkRenewalReminders).toHaveBeenCalledTimes(1);

    // Second run is idempotent for invoice creation (RenewalJob already Pending)
    const second = await service.sweepRenewals();
    expect(second.invoicesCreated).toBe(0);
    expect(createdInvoices).toHaveLength(1);
  });

  it('extends subscription and restores suspended service on applyConfirmedRenewal', async () => {
    const subUpdates: any[] = [];
    const hsUpdates: any[] = [];
    const events: any[] = [];
    const prisma = {
      orm: {
        RenewalJob: {
          where: vi.fn(() => ({
            all: vi.fn(async () => [
              { id: 'rj_1', subscriptionId: 10, status: 'Pending', invoiceId: 101 },
            ]),
            update: vi.fn(async () => {}),
          })),
        },
        Subscription: {
          where: vi.fn(() => ({
            first: vi.fn(async () => ({
              id: 10,
              uuid: 'sub_10',
              billingPeriod: 'year',
              status: 'Suspended',
              renewsAt: Temporal.Now.instant(),
            })),
            update: vi.fn(async (d: any) => {
              subUpdates.push(d);
            }),
          })),
        },
        HostingService: {
          where: vi.fn(() => ({
            all: vi.fn(async () => [
              { id: 'hs_1', providerId: 2, providerRef: 'cpanel_user', internalServiceId: 'svc_1' },
            ]),
            update: vi.fn(async (d: any) => {
              hsUpdates.push(d);
            }),
          })),
        },
        ServiceEvent: {
          create: vi.fn(async (d: any) => {
            events.push(d);
            return d;
          }),
        },
      },
    } as any;

    const providerRuntime = {
      unsuspendAccount: vi.fn(async () => {}),
    } as any;

    const service = new ServiceLifecycleService(
      prisma,
      {} as any,
      providerRuntime,
    );
    const res = await service.applyConfirmedRenewal(101);
    expect(res.extended).toBe(true);
    expect(res.restored).toBe(true);
    expect(subUpdates[0].status).toBe('Active');
    expect(hsUpdates[0].status).toBe('Active');
    expect(providerRuntime.unsuspendAccount).toHaveBeenCalledWith(2, 'cpanel_user');
    expect(events).toHaveLength(1);
  });
});
