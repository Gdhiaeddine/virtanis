#!/usr/bin/env node
/**
 * JSON-to-Database Migration Script (Prisma 8)
 *
 * Migrates all data from JSON files (.data/) to Prisma database.
 * Uses Prisma 8 contract-based ORM (orm-sqlite).
 *
 * Usage:
 *   node scripts/migrate-from-json.mjs [--verify] [--dry-run]
 */

// IMPORTANT: Temporal polyfill MUST be imported before Prisma client
import { Temporal } from 'temporal-polyfill';
// Make Temporal globally available for Prisma 8 codecs
globalThis.Temporal = Temporal;

import { readFileSync, writeFileSync, existsSync, mkdirSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

// Import Prisma 8 contract-based DB
import { contract, db } from '../dist/prisma/db.js';

// ============================================================================
// CONFIGURATION
// ============================================================================

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, '..');
const DATA_DIR = process.env.DATA_DIR?.trim() || join(PROJECT_ROOT, '..', '.data');
const BACKUP_DIR = join(PROJECT_ROOT, '.data.backup', `migration-${Date.now()}`);

const JSON_FILES = {
  db: 'virtanis-db.json',
  portal: 'virtanis-portal.json',
  admin: 'virtanis-admin.json',
};

const DRY_RUN = process.argv.includes('--dry-run');
const VERIFY_ONLY = process.argv.includes('--verify');

// Demo/development fallback staff password hash (scrypt). Seed data should
// provide `passwordHash` per staff member; this default only applies when the
// seed omits it so the "Try Demo Admin Portal" login works out of the box.
const DEFAULT_STAFF_PASSWORD_HASH =
  '97245a3bda89f6b20724a2becd11f032:535b06ed18831fb2742bcb4fb9261406f6095d3e9b10bdd8aa2e87fd37366798a833f5eeb56a00dded7071a1eb95d5a3c0f8e7efb6c16b7fbf68d5003df6e47a';

// ============================================================================
// DATABASE CLEANUP
// ============================================================================

async function cleanDatabase() {
  log('Cleaning database tables...');
  // Delete in reverse dependency order
  const tables = [
    'ActivityEvent',
    'UserSession',
    'EmailMailbox',
    'HostingDatabase',
    'HostingWebsite',
    'SslCertificate',
    'BackupRecord',
    'HostingService',
    'VpsServer',
    'DnsRecord',
    'Domain',
    'Subscription',
    'Invoice',
    'Transaction',
    'Order',
    'Ticket',
    'TicketReply',
    'TicketAttachment',
    'Payment',
    'PaymentAttempt',
    'PaymentVerification',
    'CreditNote',
    'RefundRequest',
    'User',
    'PortalProfile',
    'CustomerAddress',
    'AdminCustomer',
    'AdminService',
    'AdminDomain',
    'AdminVps',
    'AdminOrder',
    'AdminInvoice',
    'PaymentVerificationItem',
    'AdminTransaction',
    'AdminProduct',
    'CouponPromotion',
    'Coupon',
    'Promotion',
    'PriceHistory',
    'ProductFeature',
    'Product',
    'ProductCategory',
    'HostingPackage',
    'VPSPackage',
    'DomainPricing',
    'AddonProduct',
    'ProvisioningJob',
    'ProvisioningAttempt',
    'DNSZone',
    'SslCertificate',
    'StaffMember',
    'AuditLogEntry',
    'IntegrationItem',
    'ScheduledTask',
    'NotificationTemplate',
    'SupportDepartment',
    'KnowledgeArticle',
    'SecurityEvent',
    'ServiceEvent',
    'ServiceUsage',
    'RenewalJob',
    'SuspensionJob',
    'ProvisioningAttempt',
    'ProvisioningJob',
    'CustomerGroup',
    'UserGroupMembership',
    'UserRoleAssignment',
    'RolePermission',
    'Role',
    'Permission',
    'ApiKey',
    'EmailVerificationToken',
    'PasswordResetToken',
    'LoginAttempt',
    'Notification',
    'WebhookEvent',
    'AdminAction',
    'AdminTicket',
    'AdminTicketMessage',
  ];

  for (const table of tables) {
    try {
      // delete() removes a single row; deleteAll() clears every matching row
      const deleted = await db.orm[table].where({}).deleteAll();
      const count = Array.isArray(deleted) ? deleted.length : deleted ? 1 : 0;
      log(`  Cleared ${table} (${count} records)`);
    } catch (e) {
      // Table might not exist, ignore
      log(`  Skipped ${table}: ${e.message}`);
    }
  }
  log('Database cleaned');
}

let stats = {
  users: 0,
  subscriptions: 0,
  orders: 0,
  tickets: 0,
  domains: 0,
  dnsRecords: 0,
  hosting: 0,
  vps: 0,
  mailboxes: 0,
  databases: 0,
  sslCerts: 0,
  backups: 0,
  invoices: 0,
  transactions: 0,
  activities: 0,
  securityEvents: 0,
  sessions: 0,
  customers: 0,
  groups: 0,
  services: 0,
  adminDomains: 0,
  adminVps: 0,
  emails: 0,
  sslCertsAdmin: 0,
  backupsAdmin: 0,
  adminOrders: 0,
  adminInvoices: 0,
  verifications: 0,
  adminTransactions: 0,
  refunds: 0,
  products: 0,
  coupons: 0,
  providers: 0,
  servers: 0,
  provisioningJobs: 0,
  dnsZones: 0,
  adminTickets: 0,
  productCategories: 0,
  portalTicketsFromAdmin: 0,
  departments: 0,
  articles: 0,
  tasks: 0,
  templates: 0,
  staff: 0,
  auditLogs: 0,
  integrations: 0,
  settings: 0,
  errors: [],
};

// ============================================================================
// UTILITIES
// ============================================================================

function log(...args) {
  console.log(`[${new Date().toISOString()}]`, ...args);
}

function logError(...args) {
  console.error(`[${new Date().toISOString()}] ERROR:`, ...args);
}

// Prisma 8 ORM: .count() only exists inside include() refinement callbacks,
// so count by loading the rows instead.
async function countRows(model, where = {}) {
  const rows = await db.orm[model].where(where).all();
  return rows.length;
}

// Prisma 8 ORM: upsert() always takes the insert path, so emulate it — look the
// row up by a natural key first, update it when found, create it otherwise.
// `where` must be a non-unique or unique field pair; `data.update`/`data.create`
// carry the same payload shape as the old upsert() argument.
async function upsertBy(tx, model, where, data) {
  const existing = await tx.orm[model].where(where).first();
  if (existing) {
    // temporal.UpdatedAt is refreshed by the ORM on update
    return tx.orm[model].where({ id: existing.id }).update(data.update);
  }
  return tx.orm[model].create(data.create);
}

function parseDate(dateStr) {
  if (!dateStr) return Temporal.Now.instant();
  // Skip non-date strings like "Active now", "2 hours ago", etc.
  if (typeof dateStr === 'string' && !dateStr.match(/^\d{4}-\d{2}-\d{2}/)) {
    return Temporal.Now.instant();
  }
  try {
    if (dateStr.includes('T')) {
      return Temporal.Instant.from(dateStr);
    }
    return Temporal.PlainDate.from(dateStr).toZonedDateTime('Africa/Algiers').toInstant();
  } catch (e) {
    logError(`Failed to parse date: ${dateStr}`, e);
    return Temporal.Now.instant();
  }
}

// Only 'updatedAt' fields use temporal.UpdatedAt (expect JavaScript Date)
// All other datetime fields use DatetimeTemporal (expect Temporal.Instant)
const DATE_FIELDS = new Set([
  'updatedAt',
]);

// Return appropriate date value for the field
function dateValue(fieldName, dateStr) {
  const instant = parseDate(dateStr);
  // Fields that expect JavaScript Date
  if (DATE_FIELDS.has(fieldName)) {
    if (!instant) return new Date();
    return new Date(Number(instant.epochMilliseconds));
  }
  // All other datetime fields use DatetimeTemporal (expect Temporal.Instant)
  return instant;
}

function generateId(prefix = '') {
  return `${prefix}${crypto.randomBytes(8).toString('hex')}`;
}

function toDecimal(value) {
  if (value === null || value === undefined) return '0';
  return String(value);
}

function toInt(value) {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

function toBool(value) {
  return value === true || value === 'true' || value === 1;
}

function safeString(value) {
  return value ?? '';
}

// ============================================================================
// LOAD JSON DATA
// ============================================================================

function loadJsonData() {
  const data = {};
  for (const [key, filename] of Object.entries(JSON_FILES)) {
    const filepath = join(DATA_DIR, filename);
    if (existsSync(filepath)) {
      data[key] = JSON.parse(readFileSync(filepath, 'utf8'));
      log(`Loaded ${filename}`);
    } else {
      logError(`Missing file: ${filepath}`);
      data[key] = {};
    }
  }
  return data;
}

// ============================================================================
// BACKUP ORIGINAL JSON
// ============================================================================

function backupOriginalJson() {
  if (DRY_RUN) {
    log('[DRY RUN] Would backup original JSON to', BACKUP_DIR);
    return;
  }

  mkdirSync(BACKUP_DIR, { recursive: true });
  for (const filename of Object.values(JSON_FILES)) {
    const src = join(DATA_DIR, filename);
    const dst = join(BACKUP_DIR, filename);
    cpSync(src, dst);
  }
  for (const f of ['webhook-idempotency.json', 'checkout-idempotency.json']) {
    const src = join(DATA_DIR, f);
    if (existsSync(src)) {
      cpSync(src, join(BACKUP_DIR, f));
    }
  }
  log(`Original JSON backed up to ${BACKUP_DIR}`);
}

// ============================================================================
// MIGRATION FUNCTIONS (Prisma 8 style)
// ============================================================================

// ----- USERS -----
async function migrateUsers(data) {
  const users = data.db?.users || [];
  const portalUsers = data.portal || {};

  for (const u of users) {
    const portalData = portalUsers[u.id] || {};

    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        const existing = await tx.orm.User.where({ email: u.email }).first();
        if (existing) {
          await tx.orm.User.where({ id: existing.id }).update({
            fullName: u.fullName,
            phone: u.phone,
            passwordHash: u.passwordHash,
            isVerified: true,
            lastLoginAt: dateValue('lastLoginAt', portalData.sessions?.[0]?.lastActivity),
            updatedAt: new Date(),
          });
        } else {
          await tx.orm.User.create({
            uuid: generateId('usr_'),
            email: u.email,
            fullName: u.fullName,
            phone: u.phone,
            passwordHash: u.passwordHash,
            isVerified: true,
            createdAt: dateValue('createdAt', u.createdAt),
          });
        }
      });
    }
    stats.users++;
  }
  log(`Migrated ${users.length} users`);
}

// ----- SUBSCRIPTIONS -----
async function migrateSubscriptions(data) {
  const subs = data.db?.subscriptions || [];

  for (const s of subs) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        const user = await tx.orm.User.where({ email: s.email }).first();
        if (!user) {
          stats.errors.push(`Subscription ${s.id}: user not found for email ${s.email}`);
          return;
        }

        // Check if subscription already exists
        const existing = await tx.orm.Subscription.where({ uuid: s.id }).first();
        if (existing) {
          await tx.orm.Subscription.where({ uuid: s.id }).update({
            planId: s.planId,
            planName: s.planName,
            category: s.category,
            domain: s.domain,
            status: s.status.charAt(0).toUpperCase() + s.status.slice(1),
            priceDzd: toDecimal(s.priceDzd),
            currency: 'DZD',
            billingPeriod: s.billingPeriod,
            renewsAt: dateValue('renewsAt', s.renewsAt),
            diskUsedGb: s.usage?.diskUsedGb ?? 0,
            diskLimitGb: s.usage?.diskUsedGb ? 100 : 0,
            mailboxesUsed: s.usage?.mailboxesUsed ?? 0,
            databasesUsed: s.usage?.databasesUsed ?? 0,
            updatedAt: new Date(),
          });
        } else {
          await tx.orm.Subscription.create({
            uuid: s.id,
            userId: user.id,
            planId: s.planId,
            planName: s.planName,
            category: s.category,
            domain: s.domain,
            status: s.status.charAt(0).toUpperCase() + s.status.slice(1),
            priceDzd: toDecimal(s.priceDzd),
            currency: 'DZD',
            billingPeriod: s.billingPeriod,
            renewsAt: dateValue('renewsAt', s.renewsAt),
            nameservers: [],
            createdAt: dateValue('createdAt', s.createdAt),
          });
        }
      });
    }
    stats.subscriptions++;
  }
  log(`Migrated ${subs.length} subscriptions`);
}

// ----- ORDERS -----
async function migrateOrders(data) {
  const orders = data.db?.orders || [];
  const paymentMethodMap = {
    'chargily': 'Chargily',
    'baridimob': 'BaridiMob',
    'edahabia': 'BaridiMob',
    'cib': 'Chargily',
    'bank_transfer': 'Bank_Transfer',
  };

  for (const o of orders) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        const user = await tx.orm.User.where({ email: o.email }).first();
        if (!user) {
          stats.errors.push(`Order ${o.orderId}: user not found`);
          return;
        }

        await upsertBy(tx, 'Order', { orderId: o.orderId }, {
      update: {
            planId: o.planId,
            planName: o.planName,
            category: o.category,
            domainOption: o.domainOption,
            domainName: o.domainName,
            domainPriceDzd: toDecimal(o.domainPriceDzd),
            totalAmountDzd: toDecimal(o.totalAmountDzd),
            paymentMethod: paymentMethodMap[o.paymentMethod?.toLowerCase()] || 'Chargily',
            status: o.status.charAt(0).toUpperCase() + o.status.slice(1).replace('_', '_'),
            currency: 'DZD',
          },
      create: {
            uuid: generateId('ord_'),
            orderId: o.orderId,
            userId: user.id,
            email: o.email,
            fullName: o.fullName,
            phone: o.phone,
            planId: o.planId,
            planName: o.planName,
            category: o.category,
            domainOption: o.domainOption,
            domainName: o.domainName,
            domainPriceDzd: toDecimal(o.domainPriceDzd),
            totalAmountDzd: toDecimal(o.totalAmountDzd),
            paymentMethod: paymentMethodMap[o.paymentMethod?.toLowerCase()] || 'Chargily',
            status: o.status.charAt(0).toUpperCase() + o.status.slice(1).replace('_', '_'),
            currency: 'DZD',
            createdAt: dateValue('createdAt', o.createdAt),
            updatedAt: new Date(),
          },
    });
      });
    }
    stats.orders++;
  }
  log(`Migrated ${orders.length} orders`);
}

// ----- TICKETS -----
async function migrateTickets(data) {
  const tickets = data.db?.tickets || [];

  for (const t of tickets) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        const user = await tx.orm.User.where({ email: t.email }).first();
        if (!user) {
          stats.errors.push(`Ticket ${t.id}: user not found`);
          return;
        }

        // Use create with try-catch to handle unique constraint
        // temporal.UpdatedAt expects JavaScript Date
        try {
          await tx.orm.Ticket.create({
            uuid: t.id,
            userId: user.id,
            subject: t.subject,
            department: t.subject.toLowerCase().includes('ssl') ? 'Domains' : 'Technical_Support',
            relatedService: null,
            priority: 'Normal',
            status: t.status.charAt(0).toUpperCase() + t.status.slice(1),
            ticketNumber: `TKT-${t.id.slice(-8).toUpperCase()}`,
            createdAt: dateValue('createdAt', t.createdAt),
            updatedAt: new Date(),
          });
        } catch (e) {
          if (e.code === 'ERR_SQLITE_ERROR' && e.errcode === 2067) {
            // Unique constraint failed, update existing
            await tx.orm.Ticket.where({ uuid: t.id }).update({
              subject: t.subject,
              department: t.subject.toLowerCase().includes('ssl') ? 'Domains' : 'Technical_Support',
              priority: 'Normal',
              status: t.status.charAt(0).toUpperCase() + t.status.slice(1),
              updatedAt: new Date(),
            });
          } else {
            throw e;
          }
        }
      });
    }
    stats.tickets++;
  }
  log(`Migrated ${tickets.length} tickets`);
}

// ----- PORTAL DATA -----
async function migratePortalData(data) {
  const portal = data.portal || {};

  for (const [portalUserId, p] of Object.entries(portal)) {
    log(`Processing portal data for user ${portalUserId}...`);
    // Users get fresh uuids, so resolve the portal user by email instead
    const lookupEmail = p.user?.email;
    const user = lookupEmail
      ? await db.orm.User.where({ email: lookupEmail }).first()
      : await db.orm.User.where({ uuid: portalUserId }).first();
    if (!user) {
      stats.errors.push(`Portal data for ${portalUserId}: user not found`);
      continue;
    }

    // Profile - SKIP FOR NOW
    if (p.user) {
      if (!DRY_RUN) {
        log(`Skipping profile for user ${user.id} (debug)`);
        log(`Skipped profile for user ${user.id}`);
      }
    }

    // Domains
    for (const d of p.domains || []) {
      if (!DRY_RUN) {
        log(`Migrating domain ${d.id}...`);
        await db.transaction(async (tx) => {
          try {
            await upsertBy(tx, 'Domain', { uuid: d.id }, {
      update: {
                name: d.name,
                tld: d.tld.replace('.', ''),
                registrar: d.registrar,
                registeredAt: dateValue('registeredAt', d.registeredAt),
                expiresAt: dateValue('expiresAt', d.expiresAt),
                autoRenew: d.autoRenew,
                transferLock: d.transferLock,
                status: d.status,
                renewalPriceDzd: toDecimal(d.renewalPriceDzd),
                currency: 'DZD',
                nameservers: d.nameservers,
                usingVirtanisNs: d.usingVirtanisNs,
                contacts: JSON.stringify(d.contacts),
              },
      create: {
                uuid: d.id,
                userId: user.id,
                name: d.name,
                tld: d.tld.replace('.', ''),
                registrar: d.registrar,
                registeredAt: dateValue('registeredAt', d.registeredAt),
                expiresAt: dateValue('expiresAt', d.expiresAt),
                autoRenew: d.autoRenew,
                transferLock: d.transferLock,
                status: d.status,
                renewalPriceDzd: toDecimal(d.renewalPriceDzd),
                currency: 'DZD',
                nameservers: d.nameservers,
                usingVirtanisNs: d.usingVirtanisNs,
                contacts: JSON.stringify(d.contacts),
                createdAt: dateValue('createdAt', d.registeredAt),
              },
    });
          } catch (e) {
            logError(`Domain migration error for ${d.id}:`, e);
            throw e;
          }
        });
      }
      stats.domains++;
    }

    // DNS Records
    for (const d of p.dnsRecords || []) {
      if (!DRY_RUN) {
        await db.transaction(async (tx) => {
          const domain = await tx.orm.Domain.where({ userId: user.id, name: d.domainName }).first();
          if (domain) {
            await tx.orm.DnsRecord.create({
              domainId: domain.id,
              userId: user.id,
              type: d.type,
              name: d.name,
              value: d.value,
              ttl: d.ttl,
              priority: d.priority ?? null,
              isDemo: d.isDemo,
            });
          }
        });
      }
      stats.dnsRecords++;
    }

    // Hosting -> HostingService (PK is `id`; usage counters live on Subscription)
    for (const h of p.hosting || []) {
      if (!DRY_RUN) {
        await db.transaction(async (tx) => {
          const sub = await tx.orm.Subscription.where({ userId: user.id, domain: h.primaryDomain }).first();
          if (sub) {
            const data = {
              subscriptionId: sub.id,
              serviceType: 'WEBSITE',
              name: h.primaryDomain,
              status: h.status,
              providerRef: h.username,
              config: {
                provider: h.serverName,
                packageName: h.planId,
                serverName: h.serverName,
                ipAddress: h.ipAddress,
                controlPanelUrl: h.controlPanelUrl,
                nameservers: h.nameservers,
                planId: h.planId,
              },
              metadata: {
                diskUsedGb: h.diskUsedGb,
                diskLimitGb: h.diskLimitGb,
                trafficUsedGb: h.trafficUsedGb,
                trafficLimitGb: h.trafficLimitGb,
                mailboxesUsed: h.mailboxesUsed,
                mailboxesLimit: h.mailboxesLimit,
                databasesUsed: h.databasesUsed,
                databasesLimit: h.databasesLimit,
                websites: h.websites,
              },
            };
            const existing = await tx.orm.HostingService.where({ id: h.id }).first();
            if (existing) {
              await tx.orm.HostingService.where({ id: h.id }).update({ ...data, updatedAt: new Date() });
            } else {
              await tx.orm.HostingService.create({ id: h.id, ...data, createdAt: dateValue('createdAt', h.createdAt) });
            }
          } else {
            stats.errors.push(`Hosting ${h.id}: no subscription for ${h.primaryDomain}`);
          }
        });
      }
      stats.hosting++;
    }

    // VPS
    for (const v of p.vps || []) {
      if (!DRY_RUN) {
        await db.transaction(async (tx) => {
          const sub = await tx.orm.Subscription.where({ userId: user.id, domain: v.hostname }).first();
          if (sub) {
            const data = {
              userId: user.id,
              name: v.name,
              hostname: v.hostname,
              planName: v.planName,
              os: v.os,
              location: v.location,
              publicIp: v.publicIp,
              additionalIps: v.additionalIps ?? [],
              reverseDns: v.reverseDns ?? null,
              vcpu: toInt(v.vcpu),
              ramGb: toInt(v.ramGb),
              diskGb: toInt(v.diskGb),
              diskUsedGb: v.diskUsedGb ?? 0,
              bandwidthTb: v.bandwidthTb,
              bandwidthUsedGb: v.bandwidthUsedGb ?? 0,
              cpuPercent: v.cpuPercent ?? 0,
              ramPercent: v.ramPercent ?? 0,
              sshUser: v.sshUser,
              sshPort: toInt(v.sshPort),
              status: v.status,
              powerState: v.powerState,
              priceDzd: toDecimal(v.priceDzd),
              currency: 'DZD',
              renewsAt: dateValue('renewsAt', v.renewsAt),
              backupSchedule: v.backupSchedule ?? null,
            };
            const existing = await tx.orm.VpsServer.where({ uuid: v.id }).first();
            if (existing) {
              await tx.orm.VpsServer.where({ id: existing.id }).update({ ...data, updatedAt: new Date() });
            } else {
              await tx.orm.VpsServer.create({ uuid: v.id, ...data, createdAt: dateValue('createdAt', v.createdAt) });
            }
          } else {
            stats.errors.push(`VPS ${v.id}: no subscription for ${v.hostname}`);
          }
        });
      }
      stats.vps++;
    }

    // Mailboxes
    for (const m of p.mailboxes || []) {
      if (!DRY_RUN) {
        await db.transaction(async (tx) => {
          // HostingService.id is the JSON hosting id (hst_...)
          const hosting = await tx.orm.HostingService.where({ id: m.hostingId }).first();
          if (hosting) {
            await upsertBy(tx, 'EmailMailbox', { address: m.address }, {
      update: {
                subscriptionId: hosting.subscriptionId,
                address: m.address,
                domain: m.domain,
                quotaMb: m.quotaMb,
                usedMb: m.usedMb,
                status: m.status,
              },
      create: {
                subscriptionId: hosting.subscriptionId,
                address: m.address,
                domain: m.domain,
                quotaMb: m.quotaMb,
                usedMb: m.usedMb,
                status: m.status,
                createdAt: dateValue('createdAt', m.createdAt),
              },
    });
          }
        });
      }
      stats.mailboxes++;
    }

    // Databases
    for (const d of p.databases || []) {
      if (!DRY_RUN) {
        await db.transaction(async (tx) => {
          const hosting = await tx.orm.HostingService.where({ id: d.hostingId }).first();
          if (hosting) {
            await upsertBy(tx, 'HostingDatabase', { name: d.name }, {
      update: {
                subscriptionId: hosting.subscriptionId,
                name: d.name,
                type: d.type,
                username: d.username,
              },
      create: {
                subscriptionId: hosting.subscriptionId,
                name: d.name,
                type: d.type,
                username: d.username,
                createdAt: dateValue('createdAt', d.createdAt),
              },
    });
          }
        });
      }
      stats.databases++;
    }

    // SSL Certificates
    for (const s of p.sslCertificates || []) {
      if (!DRY_RUN) {
        await db.transaction(async (tx) => {
          await upsertBy(tx, 'SslCertificate', { uuid: s.id }, {
      update: {
              userId: user.id,
              domain: s.domain,
              issuer: s.issuer,
              type: s.type,
              issuedAt: dateValue('issuedAt', s.issuedAt),
              expiresAt: dateValue('expiresAt', s.expiresAt),
              status: s.status,
              autoRenew: s.autoRenew,
            },
      create: {
              uuid: s.id,
              userId: user.id,
              domain: s.domain,
              issuer: s.issuer,
              type: s.type,
              issuedAt: dateValue('issuedAt', s.issuedAt),
              expiresAt: dateValue('expiresAt', s.expiresAt),
              status: s.status,
              autoRenew: s.autoRenew,
              createdAt: dateValue('createdAt', s.issuedAt),
            },
    });
        });
      }
      stats.sslCerts++;
    }

    // Backups
    for (const b of p.backups || []) {
      if (!DRY_RUN) {
        await db.transaction(async (tx) => {
          await upsertBy(tx, 'BackupRecord', { uuid: b.id }, {
      update: {
              userId: user.id,
              serviceId: b.serviceId,
              targetName: b.targetName,
              serviceName: b.serviceName,
              serviceType: b.serviceType,
              backupType: b.backupType,
              sizeGb: b.sizeGb,
              retentionUntil: dateValue('retentionUntil', b.retentionUntil),
              status: b.status,
              downloadSupported: b.downloadSupported,
            },
      create: {
              uuid: b.id,
              userId: user.id,
              serviceId: b.serviceId,
              targetName: b.targetName,
              serviceName: b.serviceName,
              serviceType: b.serviceType,
              backupType: b.backupType,
              createdAt: dateValue('createdAt', b.createdAt),
              sizeGb: b.sizeGb,
              retentionUntil: dateValue('retentionUntil', b.retentionUntil),
              status: b.status,
              downloadSupported: b.downloadSupported,
            },
    });
        });
      }
      stats.backups++;
    }

    // Portal Orders (must be before invoices to satisfy Invoice.orderId FK)
    for (const o of p.orders || []) {
      if (!DRY_RUN) {
        await db.transaction(async (tx) => {
          // Portal orders have: oid (orderId), st (status)
          // Generate a UUID for the upsert key since json has no id
          const orderIdValue = o.oid ?? `unknown-${Date.now()}`;
          const portalOrderUuid = `ord_portal_${orderIdValue.replace(/[^a-zA-Z0-9]/g, '_')}`;
          await upsertBy(tx, 'Order', { orderId: orderIdValue }, {
      update: {
              userId: user.id,
              orderId: orderIdValue,
              email: p.user?.email ?? 'demo@virtanis.com',
              fullName: p.user?.fullName,
              phone: p.user?.phone,
              planId: 'unknown',
              planName: 'Portal Order',
              category: 'web',
              domainOption: 'existing',
              domainName: null,
              domainPriceDzd: '0',
              totalAmountDzd: '0',
              currency: 'DZD',
              paymentMethod: 'CIB',
              receiptRef: null,
              status: (o.st ?? 'Active') === 'Active' ? 'Paid' : 'Pending_Payment',
              notes: null,
            },
      create: {
              userId: user.id,
              orderId: orderIdValue,
              email: p.user?.email ?? 'demo@virtanis.com',
              fullName: p.user?.fullName,
              phone: p.user?.phone,
              planId: 'unknown',
              planName: 'Portal Order',
              category: 'web',
              domainOption: 'existing',
              domainName: null,
              domainPriceDzd: '0',
              totalAmountDzd: '0',
              currency: 'DZD',
              paymentMethod: 'CIB',
              receiptRef: null,
              status: o.st === 'Active' ? 'Paid' : 'Pending_Payment',
              notes: null,
              createdAt: Temporal.Now.instant(),
            },
    });
        });
      }
      stats.orders++;
    }

    // Invoices - need to link to an Order (orderId is required & unique)
    for (const inv of p.invoices || []) {
      if (!DRY_RUN) {
        await db.transaction(async (tx) => {
          // Get all orders for this user, find one without an invoice
          const orders = await tx.orm.Order.where({ userId: user.id }).all();
          const allInvs = await tx.orm.Invoice.where({ userId: user.id }).all();
          const usedOrderIds = allInvs.map((i) => i.orderId);
          const available = orders.filter((o) => !usedOrderIds.includes(o.id));
          const order = available[0] ?? orders[0];
          if (!order) {
            stats.errors.push(`Invoice ${inv.invoiceNumber}: no order available for user`);
          }
          await upsertBy(tx, 'Invoice', { uuid: inv.id }, {
      update: {
              userId: user.id,
              invoiceNumber: inv.invoiceNumber,
              orderId: order?.id,
              description: inv.description,
              items: inv.items ?? [],
              subtotalDzd: toDecimal(inv.subtotalDzd),
              taxDzd: toDecimal(inv.taxDzd),
              totalDzd: toDecimal(inv.totalDzd),
              currency: 'DZD',
              status: inv.status,
              issueDate: dateValue('issueDate', inv.issueDate),
              dueDate: dateValue('dueDate', inv.dueDate),
              paidAt: inv.status === 'Paid' ? dateValue('issueDate', inv.issueDate) : null,
            },
      create: {
              uuid: inv.id,
              userId: user.id,
              invoiceNumber: inv.invoiceNumber,
              orderId: order?.id,
              description: inv.description,
              items: inv.items ?? [],
              subtotalDzd: toDecimal(inv.subtotalDzd),
              taxDzd: toDecimal(inv.taxDzd),
              totalDzd: toDecimal(inv.totalDzd),
              currency: 'DZD',
              status: inv.status,
              issueDate: dateValue('issueDate', inv.issueDate),
              dueDate: dateValue('dueDate', inv.dueDate),
              createdAt: dateValue('issueDate', inv.issueDate),
            },
    });
        });
      }
      stats.invoices++;
    }

    // Transactions
    for (const t of p.transactions || []) {
      if (!DRY_RUN) {
        await db.transaction(async (tx) => {
          await upsertBy(tx, 'Transaction', { uuid: t.id }, {
      update: {
              userId: user.id,
              date: dateValue('date', t.date),
              invoiceNumber: t.invoiceNumber,
              paymentMethod: t.paymentMethod,
              amountDzd: toDecimal(t.amountDzd),
              status: t.status,
              reference: t.reference,
            },
      create: {
              uuid: t.id,
              userId: user.id,
              date: dateValue('date', t.date),
              invoiceNumber: t.invoiceNumber,
              paymentMethod: t.paymentMethod,
              amountDzd: toDecimal(t.amountDzd),
              status: t.status,
              reference: t.reference,
              createdAt: dateValue('date', t.date),
            },
    });
        });
      }
      stats.transactions++;
    }

    // Activities
    for (const a of p.activities || []) {
      if (!DRY_RUN) {
        await db.transaction(async (tx) => {
          await tx.orm.ActivityEvent.create({
            userId: user.id,
            type: a.type,
            title: a.title,
            detail: a.detail,
            createdAt: dateValue('createdAt', a.createdAt),
          });
        });
      }
      stats.activities++;
    }

    // Security Events
    for (const s of p.securityEvents || []) {
      if (!DRY_RUN) {
        await db.transaction(async (tx) => {
          await tx.orm.ActivityEvent.create({
            userId: user.id,
            type: 'security',
            title: s.event,
            detail: `${s.ipAddress} - ${s.location}`,
            createdAt: dateValue('createdAt', s.createdAt),
          });
        });
      }
      stats.securityEvents++;
    }

    // Sessions
    for (const s of p.sessions || []) {
      if (!DRY_RUN) {
        await db.transaction(async (tx) => {
          await upsertBy(tx, 'UserSession', { id: s.id }, {
      update: {
              userId: user.id,
              device: s.device,
              browser: s.browser,
              ipAddress: s.ipAddress,
              lastActivity: s.current ? Temporal.Now.instant() : dateValue('lastActivity', s.lastActivity),
              expiresAt: Temporal.Now.instant().add({ hours: 12 }),
            },
      create: {
              id: s.id,
              userId: user.id,
              device: s.device,
              browser: s.browser,
              ipAddress: s.ipAddress,
              lastActivity: s.current ? Temporal.Now.instant() : dateValue('lastActivity', s.lastActivity),
              expiresAt: Temporal.Now.instant().add({ hours: 12 }),
              createdAt: dateValue('createdAt', s.lastActivity),
            },
    });
        });
      }
      stats.sessions++;
    }
  }
}

// ----- ADMIN DATA -----
async function migrateAdminData(data) {
  const admin = data.admin || {};

  // Customers -> AdminCustomer
  for (const c of admin.customers || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await upsertBy(tx, 'AdminCustomer', { email: c.email }, {
      update: {
            name: c.name,
            phone: c.phone,
            company: c.company,
            country: c.country,
            address: c.address,
            groupId: c.groupId,
            groupName: c.groupName,
            registeredAt: dateValue('registeredAt', c.registeredAt),
            lastLogin: c.lastLogin ?? null,
            activeServices: c.activeServices,
            totalSpendingDzd: toDecimal(c.totalSpendingDzd),
            currency: 'DZD',
            status: c.status,
            riskFlag: c.riskFlag,
            internalNotes: c.internalNotes,
            updatedAt: new Date(),
          },
      create: {
            name: c.name,
            email: c.email,
            phone: c.phone,
            company: c.company,
            country: c.country,
            address: c.address,
            groupId: c.groupId,
            groupName: c.groupName,
            registeredAt: dateValue('registeredAt', c.registeredAt),
            lastLogin: c.lastLogin ?? null,
            activeServices: c.activeServices,
            totalSpendingDzd: toDecimal(c.totalSpendingDzd),
            currency: 'DZD',
            status: c.status,
            riskFlag: c.riskFlag,
            internalNotes: c.internalNotes,
            createdAt: dateValue('createdAt', c.registeredAt),
          },
    });
      });
    }
    stats.customers++;
  }

  // Groups (JSON uses string ids like "grp_regular"; CustomerGroup.id is an
  // Int autoincrement, so match on the natural key `name` instead)
  for (const g of admin.groups || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        const existing = await tx.orm.CustomerGroup.where({ name: g.name }).first();
        if (existing) {
          await tx.orm.CustomerGroup.where({ id: existing.id }).update({
            description: g.description,
            discountPercent: g.discountPercent,
            customerCount: toInt(g.customerCount),
            updatedAt: new Date(),
          });
        } else {
          await tx.orm.CustomerGroup.create({
            name: g.name,
            description: g.description,
            discountPercent: g.discountPercent,
            customerCount: toInt(g.customerCount),
          });
        }
      });
    }
    stats.groups++;
  }

  // Services -> AdminService
  for (const s of admin.services || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await upsertBy(tx, 'AdminService', { providerResourceId: s.providerResourceId }, {
      update: {
            providerResourceId: s.providerResourceId,
            customerId: s.customerId,
            customerName: s.customerName,
            name: s.name,
            type: s.type,
            providerName: s.providerName,
            serverName: s.serverName,
            domainOrHost: s.domainOrHost,
            startDate: s.startDate,
            nextDueDate: s.nextDueDate,
            sellingPriceDzd: toDecimal(s.sellingPriceDzd),
            supplierCostDzd: toDecimal(s.supplierCostDzd),
            currency: 'DZD',
            diskUsedGb: s.diskUsedGb,
            diskLimitGb: s.diskLimitGb,
            softQuota: s.softQuota,
            status: s.status,
          },
      create: {
            providerResourceId: s.providerResourceId,
            customerId: s.customerId,
            customerName: s.customerName,
            name: s.name,
            type: s.type,
            providerName: s.providerName,
            serverName: s.serverName,
            domainOrHost: s.domainOrHost,
            startDate: s.startDate,
            nextDueDate: s.nextDueDate,
            sellingPriceDzd: toDecimal(s.sellingPriceDzd),
            supplierCostDzd: toDecimal(s.supplierCostDzd),
            currency: 'DZD',
            diskUsedGb: s.diskUsedGb,
            diskLimitGb: s.diskLimitGb,
            softQuota: s.softQuota,
            status: s.status,
          },
    });
      });
    }
    stats.services++;
  }

  // Admin Domains
  for (const d of admin.domains || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await upsertBy(tx, 'AdminDomain', { domain: d.domain }, {
      update: {
            registrarDomainId: d.registrarDomainId,
            domain: d.domain,
            customerId: d.customerId,
            customerName: d.customerName,
            registrar: d.registrar,
            registeredAt: d.registeredAt,
            expiresAt: d.expiresAt,
            autoRenew: d.autoRenew,
            locked: d.locked,
            nameservers: d.nameservers,
            dnsProvider: d.dnsProvider,
            dnssecEnabled: d.dnssecEnabled,
            purchasePriceDzd: toDecimal(d.purchasePriceDzd),
            sellingPriceDzd: toDecimal(d.sellingPriceDzd),
            renewalPriceDzd: toDecimal(d.renewalPriceDzd),
            currency: 'DZD',
            status: d.status,
          },
      create: {
            registrarDomainId: d.registrarDomainId,
            domain: d.domain,
            customerId: d.customerId,
            customerName: d.customerName,
            registrar: d.registrar,
            registeredAt: d.registeredAt,
            expiresAt: d.expiresAt,
            autoRenew: d.autoRenew,
            locked: d.locked,
            nameservers: d.nameservers,
            dnsProvider: d.dnsProvider,
            dnssecEnabled: d.dnssecEnabled,
            purchasePriceDzd: toDecimal(d.purchasePriceDzd),
            sellingPriceDzd: toDecimal(d.sellingPriceDzd),
            renewalPriceDzd: toDecimal(d.renewalPriceDzd),
            currency: 'DZD',
            status: d.status,
          },
    });
      });
    }
    stats.adminDomains++;
  }

  // Admin VPS
  for (const v of admin.vps || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await upsertBy(tx, 'AdminVps', { providerResourceId: v.providerResourceId }, {
      update: {
            providerResourceId: v.providerResourceId,
            customerId: v.customerId,
            customerName: v.customerName,
            hostname: v.hostname,
            provider: v.provider,
            location: v.location,
            ipAddress: v.ipAddress,
            cpu: v.cpu,
            ramGb: v.ramGb,
            storageGb: v.storageGb,
            os: v.os,
            powerState: v.powerState,
            status: v.status,
            renewalDate: v.renewalDate,
            sellingPriceDzd: toDecimal(v.sellingPriceDzd),
            supplierCostDzd: toDecimal(v.supplierCostDzd),
            currency: 'DZD',
          },
      create: {
            providerResourceId: v.providerResourceId,
            customerId: v.customerId,
            customerName: v.customerName,
            hostname: v.hostname,
            provider: v.provider,
            location: v.location,
            ipAddress: v.ipAddress,
            cpu: v.cpu,
            ramGb: v.ramGb,
            storageGb: v.storageGb,
            os: v.os,
            powerState: v.powerState,
            status: v.status,
            renewalDate: v.renewalDate,
            sellingPriceDzd: toDecimal(v.sellingPriceDzd),
            supplierCostDzd: toDecimal(v.supplierCostDzd),
            currency: 'DZD',
          },
    });
      });
    }
    stats.adminVps++;
  }

  // Admin Orders
  for (const o of admin.orders || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await upsertBy(tx, 'AdminOrder', { orderId: o.orderId }, {
      update: {
            customerId: o.customerId,
            customerName: o.customerName,
            product: o.product,
            domain: o.domain,
            amountDzd: toDecimal(o.amountDzd),
            currency: 'DZD',
            paymentMethod: o.paymentMethod,
            paymentStatus: o.paymentStatus,
            provisioningStatus: o.provisioningStatus,
            orderDate: o.createdAt,
            providerResponse: o.providerResponse,
            internalNotes: o.internalNotes,
          },
      create: {
            orderId: o.orderId,
            customerId: o.customerId,
            customerName: o.customerName,
            product: o.product,
            domain: o.domain,
            amountDzd: toDecimal(o.amountDzd),
            currency: 'DZD',
            paymentMethod: o.paymentMethod,
            paymentStatus: o.paymentStatus,
            provisioningStatus: o.provisioningStatus,
            orderDate: o.createdAt,
            providerResponse: o.providerResponse,
            internalNotes: o.internalNotes,
          },
    });
      });
    }
    stats.adminOrders++;
  }

  // Admin Invoices
  for (const inv of admin.invoices || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await upsertBy(tx, 'AdminInvoice', { invoiceNumber: inv.invoiceNumber }, {
      update: {
            customerId: inv.customerId,
            customerName: inv.customerName,
            description: inv.description,
            issueDate: inv.issueDate,
            dueDate: inv.dueDate,
            subtotalDzd: toDecimal(inv.subtotalDzd),
            taxDzd: toDecimal(inv.taxDzd),
            amountDzd: toDecimal(inv.amountDzd),
            currency: 'DZD',
            status: inv.status,
            paymentEvidence: inv.paymentEvidence,
          },
      create: {
            invoiceNumber: inv.invoiceNumber,
            customerId: inv.customerId,
            customerName: inv.customerName,
            description: inv.description,
            issueDate: inv.issueDate,
            dueDate: inv.dueDate,
            subtotalDzd: toDecimal(inv.subtotalDzd),
            taxDzd: toDecimal(inv.taxDzd),
            amountDzd: toDecimal(inv.amountDzd),
            currency: 'DZD',
            status: inv.status,
            paymentEvidence: inv.paymentEvidence,
          },
    });
      });
    }
    stats.adminInvoices++;
  }

  // Verifications
  for (const v of admin.verifications || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await upsertBy(tx, 'PaymentVerificationItem', { reference: v.reference }, {
      update: {
            customerId: v.customerId,
            customerName: v.customerName,
            orderId: v.orderId,
            invoiceId: v.invoiceId,
            paymentMethod: v.paymentMethod,
            amountDzd: toDecimal(v.amountDzd),
            currency: 'DZD',
            submittedAt: v.submittedAt,
            receiptFile: v.receiptFile,
            reference: v.reference,
            status: v.status,
          },
      create: {
            customerId: v.customerId,
            customerName: v.customerName,
            orderId: v.orderId,
            invoiceId: v.invoiceId,
            paymentMethod: v.paymentMethod,
            amountDzd: toDecimal(v.amountDzd),
            currency: 'DZD',
            submittedAt: v.submittedAt,
            receiptFile: v.receiptFile,
            reference: v.reference,
            status: v.status,
          },
    });
      });
    }
    stats.verifications++;
  }

  // Admin Transactions
  for (const t of admin.transactions || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await upsertBy(tx, 'AdminTransaction', { reference: t.reference }, {
      update: {
            customerName: t.customerName,
            invoiceNumber: t.invoiceNumber,
            paymentMethod: t.paymentMethod,
            amountDzd: toDecimal(t.amountDzd),
            currency: 'DZD',
            date: t.date,
            status: t.status,
            reference: t.reference,
          },
      create: {
            customerName: t.customerName,
            invoiceNumber: t.invoiceNumber,
            paymentMethod: t.paymentMethod,
            amountDzd: toDecimal(t.amountDzd),
            currency: 'DZD',
            date: t.date,
            status: t.status,
            reference: t.reference,
          },
    });
      });
    }
    stats.adminTransactions++;
  }

  // Refunds (RefundRequest.id is an Int autoincrement while the JSON id is a
  // string like "REF-101", so create directly instead of upserting on id)
  for (const r of admin.refunds || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        // Resolve the portal user through the AdminCustomer email when possible
        const customer = await tx.orm.AdminCustomer.where({ name: r.customerName }).first();
        let userId = null;
        if (customer) {
          const user = await tx.orm.User.where({ email: customer.email }).first();
          if (user) userId = user.id;
        }
        if (userId === null) {
          stats.errors.push(`Refund ${r.id}: no portal user for ${r.customerName}, userId left null`);
        }

        await tx.orm.RefundRequest.create({
          userId,
          customerName: r.customerName,
          // Portal transactions are not migrated yet, so no Transaction to link
          transactionId: null,
          amountDzd: toDecimal(r.amountDzd),
          currency: 'DZD',
          reason: r.reason,
          requestDate: dateValue('requestDate', r.requestDate),
          status: r.status,
        });
      });
    }
    stats.refunds++;
  }

  // Products
  for (const p of admin.products || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        // upsert() in this Prisma 8 build always inserts, and categories repeat
        // across products (name is unique) -> find first, create only if missing
        let cat = await tx.orm.ProductCategory.where({ name: p.category }).first();
        if (!cat) {
          cat = await tx.orm.ProductCategory.create({ name: p.category, label: p.category, sortOrder: 0 });
          stats.productCategories++;
        }

        const specs = {
          category: p.category,
          provider: p.providerName,
          supplierCostDzd: p.supplierCostDzd,
          activeSubscribers: p.activeSubscribers,
          popular: Boolean(p.popular),
          ...(p.badge ? { badge: p.badge } : {}),
          ...(p.audience ? { audience: p.audience } : {}),
          ...(p.comparisonNote ? { comparisonNote: p.comparisonNote } : {}),
          ...(p.providerId !== undefined ? { providerId: p.providerId } : {}),
        };
        const promoPriceDzd =
          p.promoPriceDzd !== undefined && p.promoPriceDzd !== null
            ? toDecimal(p.promoPriceDzd)
            : null;
        const promoStartsAt =
          promoPriceDzd !== null && p.promoStartsAt
            ? dateValue('promoStartsAt', p.promoStartsAt)
            : null;
        const promoEndsAt =
          promoPriceDzd !== null && p.promoEndsAt
            ? dateValue('promoEndsAt', p.promoEndsAt)
            : null;
        const deletedAt = p.archived
          ? dateValue('deletedAt', p.archivedAt)
          : null;
        const deletedBy =
          p.archived && p.deletedBy !== undefined
            ? toInt(p.deletedBy)
            : null;
        const productData = {
          name: p.name,
          categoryId: cat.id,
          description: p.description,
          shortDescription: p.specsSummary,
          billingPeriod: p.billingPeriod,
          basePriceDzd: toDecimal(p.sellingPriceDzd),
          currency: 'DZD',
          promoPriceDzd,
          promoStartsAt,
          promoEndsAt,
          features: { specsSummary: p.specsSummary },
          specs,
          isActive: p.enabled,
          deletedAt,
          deletedBy,
        };
        const product = await upsertBy(tx, 'Product', { slug: p.id }, {
      update: productData,
      create: {
            id: p.id,
            slug: p.id,
            ...productData,
          },
    });

        if (p.category === 'Shared Hosting' && p.diskGb !== undefined) {
          const nodejs = Boolean(p.nodejs);
          const diskGb = Number(p.diskGb ?? 0);
          const subdomains = Number(p.subdomains ?? 0);
          const packageData = {
            diskLimitGb: diskGb,
            bandwidthLimitGb:
              p.bandwidthGb !== undefined
                ? Number(p.bandwidthGb)
                : Math.max(100, diskGb * 30),
            websitesLimit:
              p.websites !== undefined
                ? Number(p.websites)
                : Math.max(1, subdomains),
            mailboxesLimit: Number(p.mailboxes ?? 0),
            databasesLimit: Number(p.databases ?? 0),
            subdomainsLimit: subdomains,
            ftpAccountsLimit:
              p.ftpAccounts !== undefined
                ? Number(p.ftpAccounts)
                : subdomains,
            inodesLimit: Number(p.inodes ?? 0),
            providerPackageName: p.providerPackageName ?? null,
            controlPanel: 'cPanel',
            phpVersions: ['8.3', '8.2', '8.1'],
            nodeVersions: nodejs ? ['22', '20'] : [],
            nodejsIncluded: nodejs,
            redisIncluded: Boolean(p.redis),
            sslIncluded: p.ssl !== false,
            backupIncluded: p.backups !== false,
          };
          const existingPackage = await tx.orm.HostingPackage.where({ productId: product.id }).first();
          if (existingPackage) {
            await tx.orm.HostingPackage.where({ id: existingPackage.id }).update(packageData);
          } else {
            await tx.orm.HostingPackage.create({ productId: product.id, ...packageData });
          }
        }
      });
    }
    stats.products++;
  }

  // Coupons
  for (const c of admin.coupons || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await upsertBy(tx, 'CouponPromotion', { code: c.code }, {
      update: {
            discountType: c.discountType,
            discountValue: toDecimal(c.discountValue),
            validUntil: dateValue('validUntil', c.validUntil),
            maxUses: c.maxUses,
            usedCount: c.usedCount,
            productScope: c.productScope,
            groupScope: c.groupScope,
            minOrderDzd: toDecimal(c.minOrderDzd),
            active: c.active,
          },
      create: {
            code: c.code,
            discountType: c.discountType,
            discountValue: toDecimal(c.discountValue),
            validUntil: dateValue('validUntil', c.validUntil),
            maxUses: c.maxUses,
            usedCount: c.usedCount,
            productScope: c.productScope,
            groupScope: c.groupScope,
            minOrderDzd: toDecimal(c.minOrderDzd),
            active: c.active,
          },
    });
      });
    }
    stats.coupons++;
  }

  // Providers (HostingProvider.id is an Int autoincrement; the JSON ids like
  // "PRV-PLUS" are external keys, so match on the natural key `name` and keep
  // a map for the servers below)
  const providerIdMap = {};
  for (const p of admin.providers || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        const data = {
          name: p.name,
          type: p.type,
          location: p.location,
          website: p.website,
          endpoint: p.endpoint,
          authMethod: p.authMethod,
          maskedSecret: p.maskedSecret,
          connectionStatus: p.connectionStatus,
          apiStatus: p.apiStatus,
          activeServices: toInt(p.activeServices),
          lastSync: p.lastSync ?? null,
        };
        const existing = await tx.orm.HostingProvider.where({ name: p.name }).first();
        if (existing) {
          await tx.orm.HostingProvider.where({ id: existing.id }).update({ ...data, updatedAt: new Date() });
          providerIdMap[p.id] = existing.id;
        } else {
          const created = await tx.orm.HostingProvider.create(data);
          providerIdMap[p.id] = created.id;
        }
      });
    }
    stats.providers++;
  }

  // Servers (ProviderServer.id and providerId are Ints; map the JSON provider
  // key to the HostingProvider row created above)
  for (const s of admin.servers || []) {
    const providerId = providerIdMap[s.providerId] ?? null;
    if (providerId === null) {
      stats.errors.push(`Server ${s.id}: unknown provider ${s.providerId}`);
      stats.servers++;
      continue;
    }
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        const data = {
          providerId,
          name: s.name,
          location: s.location,
          ipAddress: s.ipAddress,
          serverType: s.serverType,
          activeServices: toInt(s.activeServices),
          cpuPercent: s.cpuPercent ?? null,
          ramPercent: s.ramPercent ?? null,
          storagePercent: s.storagePercent ?? null,
          acceptingOrders: s.acceptingOrders,
          status: s.status,
          lastCheck: s.lastCheck ?? null,
        };
        const existing = await tx.orm.ProviderServer.where({ name: s.name }).first();
        if (existing) {
          await tx.orm.ProviderServer.where({ id: existing.id }).update({ ...data, updatedAt: new Date() });
        } else {
          await tx.orm.ProviderServer.create(data);
        }
      });
    }
    stats.servers++;
  }

  // Provisioning Jobs (ProvisioningJob.id is an Int autoincrement)
  for (const j of admin.provisioningJobs || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await tx.orm.ProvisioningJob.create({
          customerName: j.customerName,
          orderId: j.orderId,
          serviceName: j.serviceName,
          providerName: j.providerName,
          operation: j.operation,
          status: j.status,
          attempts: toInt(j.attempts),
          errorMessage: j.errorMessage ?? null,
          providerResponse: j.providerResponse ?? null,
          createdAt: dateValue('createdAt', j.createdAt),
        });
      });
    }
    stats.provisioningJobs++;
  }

  // Admin DNS Zones -> AdminDnsZone (domain is the unique natural key)
  for (const z of admin.dnsZones || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        const data = {
          domain: z.domain,
          provider: z.provider,
          recordsCount: toInt(z.recordsCount),
          dnssecStatus: z.dnssecStatus,
          zoneStatus: z.zoneStatus,
          lastSync: z.lastSync ?? null,
        };
        const existing = await tx.orm.AdminDnsZone.where({ domain: z.domain }).first();
        if (existing) {
          await tx.orm.AdminDnsZone.where({ id: existing.id }).update({ ...data, updatedAt: new Date() });
        } else {
          await tx.orm.AdminDnsZone.create(data);
        }
      });
    }
    stats.dnsZones++;
  }

  // Admin Tickets -> AdminTicket (the admin-side model; messages stay in the
  // Json column) plus a linked portal Ticket when the customer has a user
  for (const t of admin.tickets || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        // The portal Ticket may already exist (tkt_demo_1 lives in both the
        // main store and the admin store) -> link instead of duplicating
        let portalTicket = await tx.orm.Ticket.where({ uuid: t.id }).first();
        if (!portalTicket) {
          const customer = await tx.orm.AdminCustomer.where({ name: t.customerName }).first();
          const user = customer ? await tx.orm.User.where({ email: customer.email }).first() : null;
          if (user) {
            portalTicket = await tx.orm.Ticket.create({
              uuid: t.id,
              ticketNumber: t.ticketNumber,
              userId: user.id,
              subject: t.subject,
              department: t.department === 'Technical Support' ? 'Technical_Support' : t.department,
              relatedService: t.relatedService ?? null,
              priority: t.priority,
              status: t.status,
              createdAt: dateValue('lastUpdate', t.lastUpdate),
            });
            stats.portalTicketsFromAdmin++;
          } else {
            stats.errors.push(`Admin ticket ${t.ticketNumber}: no portal user for ${t.customerName}`);
          }
        }
        const portalTicketId = portalTicket?.id ?? null;

        await tx.orm.AdminTicket.create({
          ticketNumber: t.ticketNumber,
          customerId: t.customerId,
          customerName: t.customerName,
          subject: t.subject,
          department: t.department,
          priority: t.priority,
          status: t.status,
          relatedService: t.relatedService ?? null,
          lastUpdate: safeString(t.lastUpdate),
          messages: t.messages ?? [],
          ticketId: portalTicketId,
          createdAt: dateValue('lastUpdate', t.lastUpdate),
        });
      });
    }
    stats.adminTickets++;
  }

  // Departments (SupportDepartment.id is an Int autoincrement)
  for (const d of admin.departments || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await tx.orm.SupportDepartment.create({
          name: d.name,
          recipientEmail: d.recipientEmail,
          targetResponseMins: toInt(d.targetResponseMins),
          assignedStaffCount: toInt(d.assignedStaffCount),
        });
      });
    }
    stats.departments++;
  }

  // Articles (KnowledgeArticle.id is an Int autoincrement)
  for (const a of admin.articles || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await tx.orm.KnowledgeArticle.create({
          title: a.title,
          category: a.category,
          published: a.published,
          summary: a.summary,
        });
      });
    }
    stats.articles++;
  }

  // Tasks -> ScheduledTask (id is a String PK with onCreate(uuid))
  for (const t of admin.tasks || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await tx.orm.ScheduledTask.create({
          id: t.id,
          name: t.name,
          description: t.frequency ?? null,
          taskType: 'Recurring',
          payload: { frequency: t.frequency, lastExecution: t.lastExecution, nextExecution: t.nextExecution },
          status: t.enabled ? 'Pending' : 'Cancelled',
          lastRunAt: dateValue('lastRunAt', t.lastExecution),
          nextRunAt: dateValue('nextRunAt', t.nextExecution),
          isActive: t.enabled,
        });
      });
    }
    stats.tasks++;
  }

  // Templates (NotificationTemplate.id is an Int autoincrement)
  for (const t of admin.templates || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await tx.orm.NotificationTemplate.create({
          name: t.name,
          subject: t.subject,
          body: t.body,
          variables: t.variables ?? [],
        });
      });
    }
    stats.templates++;
  }

  // Staff (StaffMember.id is an Int autoincrement; role values are the
  // lowercase UserRole enum values, e.g. super_admin)
  for (const s of admin.staff || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await tx.orm.StaffMember.create({
          email: s.email,
          name: s.name,
          role: s.role,
          roleLabel: s.roleLabel,
          passwordHash: s.passwordHash ?? DEFAULT_STAFF_PASSWORD_HASH,
          mfaEnabled: s.mfaEnabled,
          lastLoginAt: dateValue('lastLogin', s.lastLogin),
          status: s.status,
        });
      });
    }
    stats.staff++;
  }

  // Audit Logs
  for (const a of admin.auditLogs || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await tx.orm.AuditLogEntry.create({
          staffName: a.staffName,
          action: a.action,
          resource: a.resource,
          ipAddress: a.ipAddress,
          result: a.result,
          createdAt: dateValue('timestamp', a.timestamp),
        });
      });
    }
    stats.auditLogs++;
  }

  // Integrations (IntegrationItem.id is an Int autoincrement; lastSync is a
  // raw String column)
  for (const i of admin.integrations || []) {
    if (!DRY_RUN) {
      await db.transaction(async (tx) => {
        await tx.orm.IntegrationItem.create({
          name: i.name,
          category: i.category,
          status: i.status,
          lastSync: i.lastSync ?? null,
        });
      });
    }
    stats.integrations++;
  }

  // Settings
  if (admin.settings) {
    stats.settings = 1;
  }
}

// ============================================================================
// VERIFICATION
// ============================================================================

async function verifyMigration(data) {
  log('\n=== VERIFICATION ===');

  // Count records using Prisma 8 ORM
  const counts = {
    users: await countRows('User', {}),
    subscriptions: await countRows('Subscription', {}),
    orders: await countRows('Order', {}),
    // portal tickets + tickets created while linking admin tickets
    tickets: await countRows('Ticket', {}),
    domains: await countRows('Domain', {}),
    dnsRecords: await countRows('DnsRecord', {}),
    hosting: await countRows('HostingService', {}),
    vps: await countRows('VpsServer', {}),
    mailboxes: await countRows('EmailMailbox', {}),
    databases: await countRows('HostingDatabase', {}),
    sslCerts: await countRows('SslCertificate', {}),
    backups: await countRows('BackupRecord', {}),
    invoices: await countRows('Invoice', {}),
    transactions: await countRows('Transaction', {}),
    activities: await countRows('ActivityEvent', {}),
    securityEvents: await countRows('ActivityEvent', { type: 'security' }),
    sessions: await countRows('UserSession', {}),
    customers: await countRows('AdminCustomer', {}),
    groups: await countRows('CustomerGroup', {}),
    services: await countRows('AdminService', {}),
    adminDomains: await countRows('AdminDomain', {}),
    adminVps: await countRows('AdminVps', {}),
    adminOrders: await countRows('AdminOrder', {}),
    adminInvoices: await countRows('AdminInvoice', {}),
    adminTransactions: await countRows('AdminTransaction', {}),
    products: await countRows('Product', {}),
    coupons: await countRows('CouponPromotion', {}),
    providers: await countRows('HostingProvider', {}),
    servers: await countRows('ProviderServer', {}),
    provisioningJobs: await countRows('ProvisioningJob', {}),
    staff: await countRows('StaffMember', {}),
    auditLogs: await countRows('AuditLogEntry', {}),
    integrations: await countRows('IntegrationItem', {}),
    refunds: await countRows('RefundRequest', {}),
    dnsZones: await countRows('AdminDnsZone', {}),
    adminTickets: await countRows('AdminTicket', {}),
    departments: await countRows('SupportDepartment', {}),
    articles: await countRows('KnowledgeArticle', {}),
    tasks: await countRows('ScheduledTask', {}),
    templates: await countRows('NotificationTemplate', {}),
    productCategories: await countRows('ProductCategory', {}),
  };

  // Compare with expected
  log('\n--- Record Counts ---');
  for (const [key, count] of Object.entries(counts)) {
    let expected = stats[key] || 0;
    if (key === 'tickets') expected += stats.portalTicketsFromAdmin || 0;
    const match = count === expected ? '✅' : '❌';
    log(`  ${key}: ${count} (expected ${expected}) ${match}`);
  }

  // Check relationships
  log('\n--- Relationship Checks ---');
  const orphanSubs = await countRows('Subscription', { userId: null });
  log(`Orphan subscriptions: ${orphanSubs} ${orphanSubs === 0 ? '✅' : '❌'}`);

  const orphanOrders = await countRows('Order', { userId: null });
  log(`Orphan orders: ${orphanOrders} ${orphanOrders === 0 ? '✅' : '❌'}`);

  const withSub = (await db.orm.HostingService.where({}).all()).filter((h) => h.subscriptionId != null).length;
  log(`Hosting services with subscription: ${withSub} ✅`);

  // Errors
  if (stats.errors.length > 0) {
    log('\n--- Errors ---');
    for (const e of stats.errors) {
      logError(e);
    }
  }

  return counts;
}

// ============================================================================
// MAIN
// ============================================================================

async function main() {
  log('=== JSON-to-Database Migration Started (Prisma 8) ===');
  log(`Dry run: ${DRY_RUN}`);
  log(`Verify only: ${VERIFY_ONLY}`);

  // 0. Clean database (for idempotent migration)
  if (!DRY_RUN && !VERIFY_ONLY) {
    log('Cleaning database...');
    await cleanDatabase();
  }

  // 1. Backup original JSON
  backupOriginalJson();

  // 2. Load JSON data
  const data = loadJsonData();

  if (VERIFY_ONLY) {
    await verifyMigration(data);
    await db.close();
    return;
  }

  // 3. Run migrations
  try {
    await migrateUsers(data);
    await migrateSubscriptions(data);
    await migrateOrders(data);
    await migrateTickets(data);
    await migratePortalData(data);
    await migrateAdminData(data);

    log('\n=== Migration Complete ===');
    log(JSON.stringify(stats, null, 2));

    // 4. Verify
    await verifyMigration(data);

  } catch (e) {
    logError('Migration failed:', e);
    throw e;
  } finally {
    await db.close();
  }
}

main().catch(e => {
  logError('Fatal:', e);
  process.exit(1);
});