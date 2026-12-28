import { describe, expect, it, vi } from 'vitest';
import { NotificationsService } from './notifications.service.js';

describe('NotificationsService', () => {
  it('respects disabled dashboard preference for editable categories', async () => {
    const createdNotifs: any[] = [];
    const prisma = {
      orm: {
        PortalProfile: {
          where: vi.fn(() => ({
            first: vi.fn(async () => ({
              notifications: {
                ticketUpdates: { email: false, dashboard: false },
              },
            })),
          })),
        },
        Notification: {
          create: vi.fn(async (d: any) => {
            createdNotifs.push(d);
            return d;
          }),
        },
      },
    } as any;

    const svc = new NotificationsService(prisma);
    const res = await svc.dispatchNotification({
      userId: 1,
      toEmail: 'client@atlas.dz',
      category: 'ticketUpdates',
      type: 'ticket',
      title: 'Ticket reply',
      message: 'Support replied',
    });

    expect(res.inAppCreated).toBe(false);
    expect(res.emailStatus).toBeNull();
    expect(createdNotifs).toHaveLength(0);
  });

  it('always creates in-app notification for locked categories and marks read', async () => {
    const createdNotifs: any[] = [];
    const updates: any[] = [];
    const prisma = {
      orm: {
        PortalProfile: {
          where: vi.fn(() => ({
            first: vi.fn(async () => ({
              notifications: {
                securityAlerts: { email: false, dashboard: false },
              },
            })),
          })),
        },
        Notification: {
          create: vi.fn(async (d: any) => {
            createdNotifs.push({ id: 9, ...d });
            return { id: 9, ...d };
          }),
          where: vi.fn(() => ({
            first: vi.fn(async () => ({ id: 9, userId: 1, read: false })),
            update: vi.fn(async (d: any) => {
              updates.push(d);
            }),
          })),
        },
      },
    } as any;

    const svc = new NotificationsService(prisma);
    const res = await svc.dispatchNotification({
      userId: 1,
      toEmail: 'client@atlas.dz',
      category: 'securityAlerts',
      type: 'security',
      title: '2FA Enabled',
      message: 'Two-factor authentication enabled',
    });
    expect(res.inAppCreated).toBe(true);
    expect(createdNotifs).toHaveLength(1);

    await svc.markRead(1, 9, true);
    expect(updates[0]).toEqual({ read: true });
  });
});
