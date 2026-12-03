import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { hashPassword } from "./auth";

export interface UserRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  createdAt: string;
}

export type PublicUser = Omit<UserRecord, "passwordHash">;

export interface SubscriptionRecord {
  id: string;
  userId: string;
  email: string;
  planId: string;
  planName: string;
  category: "web" | "vps";
  domain: string;
  status: "active" | "pending_verification" | "suspended";
  priceDzd: number;
  billingPeriod: "year" | "month";
  renewsAt: string;
  usage: {
    diskUsedGb: number;
    mailboxesUsed: number;
    databasesUsed: number;
    subdomainsUsed: number;
  };
  createdAt: string;
}

export interface OrderRecord {
  orderId: string;
  userId?: string;
  email: string;
  fullName: string;
  phone: string;
  planId: string;
  planName: string;
  category: "web" | "vps";
  domainOption: string;
  domainName: string;
  domainPriceDzd: number;
  totalAmountDzd: number;
  paymentMethod: string;
  receiptRef?: string;
  status: "paid" | "pending_verification";
  createdAt: string;
}

export interface SupportTicketRecord {
  id: string;
  userId: string;
  email: string;
  subject: string;
  message: string;
  status: "open" | "answered";
  createdAt: string;
}

interface DatabaseSchema {
  users: UserRecord[];
  subscriptions: SubscriptionRecord[];
  orders: OrderRecord[];
  tickets: SupportTicketRecord[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "virtanis-db.json");

function buildSeedData(): DatabaseSchema {
  const demoUserId = "usr_demo_virtanis";
  const now = new Date();
  const nextYear = new Date(now);
  nextYear.setFullYear(nextYear.getFullYear() + 1);
  const nextMonth = new Date(now);
  nextMonth.setMonth(nextMonth.getMonth() + 1);

  return {
    users: [
      {
        id: demoUserId,
        fullName: "Demo Client",
        email: "demo@virtanis.com",
        phone: "+213 560 84 83 22",
        passwordHash: hashPassword("Virtanis2026!"),
        createdAt: now.toISOString(),
      },
    ],
    subscriptions: [
      {
        id: "sub_demo_web_1",
        userId: demoUserId,
        email: "demo@virtanis.com",
        planId: "v-business",
        planName: "V-Business",
        category: "web",
        domain: "atlas-tech.dz",
        status: "active",
        priceDzd: 7000,
        billingPeriod: "year",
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
        id: "sub_demo_vps_1",
        userId: demoUserId,
        email: "demo@virtanis.com",
        planId: "v-vps-2",
        planName: "V-VPS 2",
        category: "vps",
        domain: "api.atlas-tech.dz",
        status: "active",
        priceDzd: 4500,
        billingPeriod: "month",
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
        orderId: "VRT-20261201-A1B2",
        userId: demoUserId,
        email: "demo@virtanis.com",
        fullName: "Demo Client",
        phone: "+213 560 84 83 22",
        planId: "v-business",
        planName: "V-Business",
        category: "web",
        domainOption: "new",
        domainName: "atlas-tech.dz",
        domainPriceDzd: 1500,
        totalAmountDzd: 8500,
        paymentMethod: "chargily",
        status: "paid",
        createdAt: now.toISOString(),
      },
    ],
    tickets: [
      {
        id: "tkt_demo_1",
        userId: demoUserId,
        email: "demo@virtanis.com",
        subject: "Enable Redis cache for Node.js app",
        message: "Please confirm Redis endpoint details for atlas-tech.dz.",
        status: "answered",
        createdAt: now.toISOString(),
      },
    ],
  };
}

async function readDb(): Promise<DatabaseSchema> {
  try {
    const raw = await fs.readFile(DB_FILE, "utf8");
    return JSON.parse(raw) as DatabaseSchema;
  } catch {
    const seed = buildSeedData();
    await writeDb(seed);
    return seed;
  }
}

async function writeDb(data: DatabaseSchema): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2), "utf8");
}

export function toPublicUser(user: UserRecord): PublicUser {
  const { passwordHash: _, ...rest } = user;
  void _;
  return rest;
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const db = await readDb();
  const normalized = email.trim().toLowerCase();
  return db.users.find((u) => u.email.toLowerCase() === normalized) ?? null;
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  const db = await readDb();
  return db.users.find((u) => u.id === id) ?? null;
}

export async function createUser(input: {
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
}): Promise<UserRecord> {
  const db = await readDb();
  const normalizedEmail = input.email.trim().toLowerCase();
  const user: UserRecord = {
    id: `usr_${crypto.randomBytes(6).toString("hex")}`,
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

  await writeDb(db);
  return user;
}

export async function recordOrderAndSubscription(input: {
  orderId: string;
  userId?: string;
  email: string;
  fullName: string;
  phone: string;
  planId: string;
  planName: string;
  category: "web" | "vps";
  domainOption: string;
  domainName: string;
  domainPriceDzd: number;
  totalAmountDzd: number;
  paymentMethod: string;
  receiptRef?: string;
  priceDzd: number;
  billingPeriod: "year" | "month";
  status: "paid" | "pending_verification";
}): Promise<void> {
  const db = await readDb();
  const normalizedEmail = input.email.trim().toLowerCase();
  const matchedUser =
    (input.userId ? db.users.find((u) => u.id === input.userId) : undefined) ??
    db.users.find((u) => u.email.toLowerCase() === normalizedEmail);

  const now = new Date();
  const renew = new Date(now);
  if (input.billingPeriod === "year") {
    renew.setFullYear(renew.getFullYear() + 1);
  } else {
    renew.setMonth(renew.getMonth() + 1);
  }

  db.orders.unshift({
    orderId: input.orderId,
    userId: matchedUser?.id,
    email: normalizedEmail,
    fullName: input.fullName,
    phone: input.phone,
    planId: input.planId,
    planName: input.planName,
    category: input.category,
    domainOption: input.domainOption,
    domainName: input.domainName || "pending-setup.virtanis.dz",
    domainPriceDzd: input.domainPriceDzd,
    totalAmountDzd: input.totalAmountDzd,
    paymentMethod: input.paymentMethod,
    receiptRef: input.receiptRef,
    status: input.status,
    createdAt: now.toISOString(),
  });

  db.subscriptions.unshift({
    id: `sub_${crypto.randomBytes(5).toString("hex")}`,
    userId: matchedUser?.id ?? "",
    email: normalizedEmail,
    planId: input.planId,
    planName: input.planName,
    category: input.category,
    domain: input.domainName || "app.virtanis.dz",
    status: input.status === "paid" ? "active" : "pending_verification",
    priceDzd: input.priceDzd,
    billingPeriod: input.billingPeriod,
    renewsAt: renew.toISOString().slice(0, 10),
    usage: {
      diskUsedGb: 0.1,
      mailboxesUsed: 0,
      databasesUsed: 0,
      subdomainsUsed: 0,
    },
    createdAt: now.toISOString(),
  });

  await writeDb(db);
}

export async function getUserPortalData(userId: string, email: string) {
  const db = await readDb();
  const normalizedEmail = email.toLowerCase();

  const subscriptions = db.subscriptions.filter(
    (s) => s.userId === userId || s.email.toLowerCase() === normalizedEmail
  );
  const orders = db.orders.filter(
    (o) => o.userId === userId || o.email.toLowerCase() === normalizedEmail
  );
  const tickets = db.tickets.filter(
    (t) => t.userId === userId || t.email.toLowerCase() === normalizedEmail
  );

  return { subscriptions, orders, tickets };
}

export async function createSupportTicket(input: {
  userId: string;
  email: string;
  subject: string;
  message: string;
}): Promise<SupportTicketRecord> {
  const db = await readDb();
  const ticket: SupportTicketRecord = {
    id: `tkt_${crypto.randomBytes(5).toString("hex")}`,
    userId: input.userId,
    email: input.email.toLowerCase(),
    subject: input.subject.trim(),
    message: input.message.trim(),
    status: "open",
    createdAt: new Date().toISOString(),
  };
  db.tickets.unshift(ticket);
  await writeDb(db);
  return ticket;
}
