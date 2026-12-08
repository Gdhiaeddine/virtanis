import path from 'node:path';
import { hashPassword } from '../auth/session.js';
import type {
  OrderRecord,
  SubscriptionRecord,
} from '../checkout/checkout.dto.js';
import type { SupportTicketRecord } from '../tickets/tickets.dto.js';
import type { UserRecord } from '../users/users.dto.js';
import { DATA_DIR, readJsonFile, writeJsonFile } from './json-file.js';

const DB_FILE = path.join(DATA_DIR, 'virtanis-db.json');

/**
 * `.data/virtanis-db.json` holds the customer database: users plus the
 * orders, subscriptions and tickets keyed to them. The file is monolithic, so
 * the repositories that own each collection (users, checkout, tickets) share
 * this accessor; each still owns its own slice logic.
 */
export interface DatabaseSchema {
  users: UserRecord[];
  subscriptions: SubscriptionRecord[];
  orders: OrderRecord[];
  tickets: SupportTicketRecord[];
}

function buildSeedData(): DatabaseSchema {
  const demoUserId = 'usr_demo_virtanis';
  const now = new Date();
  const nextYear = new Date(now);
  nextYear.setFullYear(nextYear.getFullYear() + 1);
  const nextMonth = new Date(now);
  nextMonth.setMonth(nextMonth.getMonth() + 1);

  return {
    users: [
      {
        id: demoUserId,
        fullName: 'Demo Client',
        email: 'demo@virtanis.com',
        phone: '+213 560 84 83 22',
        passwordHash: hashPassword('Virtanis2026!'),
        createdAt: now.toISOString(),
      },
    ],
    subscriptions: [
      {
        id: 'sub_demo_web_1',
        userId: demoUserId,
        email: 'demo@virtanis.com',
        planId: 'v-business',
        planName: 'V-Business',
        category: 'web',
        domain: 'atlas-tech.dz',
        status: 'active',
        priceDzd: 7000,
        billingPeriod: 'year',
        renewsAt: nextYear.toISOString().slice(0, 10),
        usage: {
          diskUsedGb: 4.8,
          mailboxesUsed: 9,
          databasesUsed: 4,
          subdomainsUsed: 6,
        },
        createdAt: now.toISOString(),
      },
      {
        id: 'sub_demo_vps_1',
        userId: demoUserId,
        email: 'demo@virtanis.com',
        planId: 'v-vps-2',
        planName: 'V-VPS 2',
        category: 'vps',
        domain: 'api.atlas-tech.dz',
        status: 'active',
        priceDzd: 4500,
        billingPeriod: 'month',
        renewsAt: nextMonth.toISOString().slice(0, 10),
        usage: {
          diskUsedGb: 26,
          mailboxesUsed: 0,
          databasesUsed: 0,
          subdomainsUsed: 0,
        },
        createdAt: now.toISOString(),
      },
    ],
    orders: [
      {
        orderId: 'VRT-20261201-A1B2',
        userId: demoUserId,
        email: 'demo@virtanis.com',
        fullName: 'Demo Client',
        phone: '+213 560 84 83 22',
        planId: 'v-business',
        planName: 'V-Business',
        category: 'web',
        domainOption: 'new',
        domainName: 'atlas-tech.dz',
        domainPriceDzd: 1500,
        totalAmountDzd: 8500,
        paymentMethod: 'chargily',
        status: 'paid',
        createdAt: now.toISOString(),
      },
    ],
    tickets: [
      {
        id: 'tkt_demo_1',
        userId: demoUserId,
        email: 'demo@virtanis.com',
        subject: 'Enable Redis cache for Node.js app',
        message: 'Please confirm Redis endpoint details for atlas-tech.dz.',
        status: 'answered',
        createdAt: now.toISOString(),
      },
    ],
  };
}

export function readCustomerDb(): Promise<DatabaseSchema> {
  return readJsonFile(DB_FILE, buildSeedData);
}

export function writeCustomerDb(data: DatabaseSchema): Promise<void> {
  return writeJsonFile(DB_FILE, data);
}
