import 'dotenv/config';
import crypto from 'node:crypto';
import { db } from '../dist/prisma/db.js';
import { orm } from '../dist/prisma/orm.js';
import { HOSTING_PLANS, VPS_PLANS } from '../dist/lib/hosting-plans.js';

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

async function ensureCategory(name, label, description, sortOrder) {
  const existing = await orm.ProductCategory.where({ name }).first();
  if (existing) return existing;
  return orm.ProductCategory.create({
    name,
    label,
    description,
    sortOrder,
    isActive: true,
  });
}

async function seedCatalog() {
  const webCat = await ensureCategory('web-hosting', 'Web Hosting', 'Shared cPanel Web Hosting Plans', 1);
  const vpsCat = await ensureCategory('vps', 'KVM VPS', 'Dedicated KVM Virtual Private Servers', 2);

  let createdCount = 0;
  let skippedCount = 0;

  for (const [index, plan] of HOSTING_PLANS.entries()) {
    const existing = await orm.Product.where({ slug: plan.id }).first();
    if (existing) {
      skippedCount += 1;
      continue;
    }

    const product = await orm.Product.create({
      name: plan.name,
      slug: plan.id,
      categoryId: webCat.id,
      description: plan.description,
      shortDescription: `${plan.specs.diskGb} GB NVMe • ${plan.specs.bandwidthLabel} • ${plan.specs.websitesLabel}`,
      billingPeriod: plan.period === 'month' ? 'monthly' : 'yearly',
      basePriceDzd: String(plan.priceDzd),
      currency: 'DZD',
      promoPriceDzd: null,
      features: { specsSummary: plan.description },
      specs: {
        category: 'Web Hosting',
        providerName: 'Plus Datacenter WHM',
        diskGb: plan.specs.diskGb,
        bandwidthGb: plan.specs.bandwidthGb ?? 0,
        websites: plan.specs.websites ?? 1,
        mailboxes: plan.specs.mailboxes ?? 10,
        databases: plan.specs.databases ?? 5,
        subdomains: plan.specs.subdomains ?? 10,
        ftpAccounts: plan.specs.ftpAccounts ?? 5,
        inodes: plan.specs.inodes ?? 250000,
        nodejs: Boolean(plan.specs.nodejs),
        badge: plan.badge ?? null,
      },
      isActive: true,
      sortOrder: index,
    });

    await orm.HostingPackage.create({
      productId: product.id,
      diskLimitGb: plan.specs.diskGb,
      bandwidthLimitGb: plan.specs.bandwidthGb ?? 0,
      websitesLimit: plan.specs.websites ?? 1,
      mailboxesLimit: plan.specs.mailboxes ?? 10,
      databasesLimit: plan.specs.databases ?? 5,
      subdomainsLimit: plan.specs.subdomains ?? 10,
      ftpAccountsLimit: plan.specs.ftpAccounts ?? 5,
      inodesLimit: plan.specs.inodes ?? 250000,
      providerPackageName: plan.id,
      controlPanel: 'cPanel',
      phpVersions: ['8.3', '8.2', '8.1'],
      nodeVersions: plan.specs.nodejs ? ['22', '20'] : [],
      nodejsIncluded: Boolean(plan.specs.nodejs),
    });

    createdCount += 1;
  }

  for (const [index, vps] of VPS_PLANS.entries()) {
    const existing = await orm.Product.where({ slug: vps.id }).first();
    if (existing) {
      skippedCount += 1;
      continue;
    }

    await orm.Product.create({
      name: vps.name,
      slug: vps.id,
      categoryId: vpsCat.id,
      description: vps.description,
      shortDescription: `${vps.specs.vcpu} vCPU • ${vps.specs.ramGb} GB RAM • ${vps.specs.diskGb} GB NVMe`,
      billingPeriod: vps.period === 'year' ? 'yearly' : 'monthly',
      basePriceDzd: String(vps.priceDzd),
      currency: 'DZD',
      promoPriceDzd: null,
      features: { specsSummary: vps.description },
      specs: {
        category: 'KVM VPS',
        providerName: 'Proxmox VE',
        vcpu: vps.specs.vcpu,
        ramGb: vps.specs.ramGb,
        diskGb: vps.specs.diskGb,
        bandwidthLabel: vps.specs.bandwidthLabel,
        badge: vps.badge ?? null,
      },
      isActive: true,
      sortOrder: HOSTING_PLANS.length + index,
    });

    createdCount += 1;
  }

  console.log(`[seed] Catalog packages/offers: ${createdCount} created, ${skippedCount} already present.`);
}

async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? '').trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? '';
  const name = (process.env.SEED_ADMIN_NAME ?? 'Super Administrator').trim();

  if (!email || !password) {
    console.log('[seed] Skipping admin seed (set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to create initial super_admin).');
    return;
  }

  if (password.length < 12) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters long.');
  }

  const existing = await orm.StaffMember.where({ email }).first();
  if (existing) {
    console.log(`[seed] Admin staff member ${email} already exists (id=${existing.id}).`);
    return;
  }

  await orm.StaffMember.create({
    name,
    email,
    role: 'super_admin',
    roleLabel: 'Super Administrator',
    passwordHash: hashPassword(password),
    mfaEnabled: false,
    status: 'Active',
  });

  console.log(`[seed] Created initial super_admin: ${email}`);
}

async function main() {
  try {
    await seedCatalog();
    await seedAdmin();
  } finally {
    await db?.$disconnect?.().catch?.(() => undefined);
  }
}

main().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
