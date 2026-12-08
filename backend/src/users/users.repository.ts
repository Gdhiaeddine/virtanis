import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { readCustomerDb, writeCustomerDb } from '../common/customer-db.js';
import type { UserRecord } from './users.dto.js';

/**
 * Data access for the `users` collection of `.data/virtanis-db.json`.
 * Reads of the sibling collections (orders, subscriptions, tickets) happen
 * here only for the per-customer summary and the link-on-create rule.
 */
@Injectable()
export class UsersRepository {
  async findByEmail(email: string): Promise<UserRecord | null> {
    const db = await readCustomerDb();
    const normalized = email.trim().toLowerCase();
    return db.users.find((u) => u.email.toLowerCase() === normalized) ?? null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const db = await readCustomerDb();
    return db.users.find((u) => u.id === id) ?? null;
  }

  async create(input: {
    fullName: string;
    email: string;
    phone: string;
    passwordHash: string;
  }): Promise<UserRecord> {
    const db = await readCustomerDb();
    const normalizedEmail = input.email.trim().toLowerCase();
    const user: UserRecord = {
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      fullName: input.fullName.trim(),
      email: normalizedEmail,
      phone: input.phone.trim(),
      passwordHash: input.passwordHash,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);

    // Link any prior orders/subscriptions made with this email
    db.orders.forEach((o) => {
      if (!o.userId && o.email.toLowerCase() === normalizedEmail) {
        o.userId = user.id;
      }
    });
    db.subscriptions.forEach((s) => {
      if (!s.userId && s.email.toLowerCase() === normalizedEmail) {
        s.userId = user.id;
      }
    });

    await writeCustomerDb(db);
    return user;
  }

  /** Every customer-database record belonging to one user (id or email). */
  async getUserPortalData(userId: string, email: string) {
    const db = await readCustomerDb();
    const normalizedEmail = email.toLowerCase();

    const subscriptions = db.subscriptions.filter(
      (s) => s.userId === userId || s.email.toLowerCase() === normalizedEmail,
    );
    const orders = db.orders.filter(
      (o) => o.userId === userId || o.email.toLowerCase() === normalizedEmail,
    );
    const tickets = db.tickets.filter(
      (t) => t.userId === userId || t.email.toLowerCase() === normalizedEmail,
    );

    return { subscriptions, orders, tickets };
  }
}
