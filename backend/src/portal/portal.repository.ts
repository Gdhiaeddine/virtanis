import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { DATA_DIR, readJsonFile, writeJsonFile } from '../common/json-file.js';
import { UsersRepository } from '../users/users.repository.js';
import { buildDemoSnapshot, buildEmptySnapshot } from './portal.seed.js';
import type { PortalSnapshot } from './portal.types.js';

const PORTAL_FILE = path.join(DATA_DIR, 'virtanis-portal.json');

type PortalDb = Record<string, PortalSnapshot>;

/**
 * Data access for `.data/virtanis-portal.json`: one snapshot per user,
 * seeded on first read and merged with live checkout records from the
 * customer database.
 */
@Injectable()
export class PortalRepository {
  constructor(private readonly users: UsersRepository) {}

  async getSnapshot(userId: string, email: string): Promise<PortalSnapshot> {
    const db = await readJsonFile<PortalDb>(PORTAL_FILE, () => ({}));
    let snap = db[userId];

    if (!snap) {
      const user = await this.users.findById(userId);
      const fullName = user?.fullName ?? 'Virtanis Client';
      const phone = user?.phone ?? '+213 560 00 00 00';
      snap =
        userId === 'usr_demo_virtanis'
          ? buildDemoSnapshot(userId, fullName, email, phone)
          : buildEmptySnapshot(userId, fullName, email, phone);
      db[userId] = snap;
      await writeJsonFile(PORTAL_FILE, db);
    }

    // Merge any live checkout orders/tickets stored in virtanis-db.json
    const legacy = await this.users.getUserPortalData(userId, email);
    const existingOrderIds = new Set(snap.orders.map((o) => o.orderId));
    const mergedOrders = [...snap.orders];
    for (const o of legacy.orders) {
      if (!existingOrderIds.has(o.orderId)) {
        mergedOrders.unshift({
          orderId: o.orderId,
          userId,
          product: `${o.planName} (${o.domainName})`,
          category: o.category === 'vps' ? 'VPS' : 'Web Hosting',
          domainName: o.domainName,
          amountDzd: o.totalAmountDzd,
          paymentMethod: o.paymentMethod,
          paymentStatus: o.status === 'paid' ? 'Paid' : 'Review',
          status: o.status === 'paid' ? 'Active' : 'Payment Review',
          invoiceId: `inv_${o.orderId}`,
          createdAt: o.createdAt.slice(0, 10),
          steps: [
            { label: 'Order placed', completed: true },
            { label: 'Payment verification', completed: o.status === 'paid' },
            { label: 'Provisioning', completed: o.status === 'paid' },
          ],
        });
      }
    }

    const existingTicketIds = new Set(snap.tickets.map((t) => t.id));
    const mergedTickets = [...snap.tickets];
    for (const t of legacy.tickets) {
      if (!existingTicketIds.has(t.id)) {
        mergedTickets.unshift({
          id: t.id,
          ticketNumber: `TKT-${t.id.slice(-4).toUpperCase()}`,
          userId,
          subject: t.subject,
          department: 'Technical Support',
          priority: 'Normal',
          status: t.status === 'answered' ? 'Answered' : 'Open',
          createdAt: t.createdAt,
          updatedAt: t.createdAt,
          replies: [
            {
              id: `rep_${t.id}`,
              authorName: snap.user.fullName,
              authorRole: 'customer',
              message: t.message,
              createdAt: t.createdAt,
            },
          ],
        });
      }
    }

    return {
      ...snap,
      orders: mergedOrders,
      tickets: mergedTickets,
    };
  }

  async mutateSnapshot(
    userId: string,
    email: string,
    updater: (snap: PortalSnapshot) => PortalSnapshot | Promise<PortalSnapshot>,
  ): Promise<PortalSnapshot> {
    const current = await this.getSnapshot(userId, email);
    const updated = await updater(current);
    const db = await readJsonFile<PortalDb>(PORTAL_FILE, () => ({}));
    db[userId] = updated;
    await writeJsonFile(PORTAL_FILE, db);
    return updated;
  }
}
