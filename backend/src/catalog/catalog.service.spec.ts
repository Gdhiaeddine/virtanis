import { describe, expect, it, vi } from 'vitest';
import {
  HOSTING_CATALOG_DISCLAIMER,
  HOSTING_PLANS,
  calculateEstimatedMargin,
} from '../lib/hosting-plans.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CatalogService } from './catalog.service.js';

type Row = Record<string, any>;

function matches(row: Row, where: Row): boolean {
  return Object.entries(where).every(([key, value]) => row[key] === value);
}

function createModel(rows: Row[] = []) {
  let nextId = 1;
  return {
    rows,
    where: vi.fn((where: Row) => ({
      all: vi.fn(async () => rows.filter((row) => matches(row, where))),
      first: vi.fn(
        async () => rows.find((row) => matches(row, where)) ?? null,
      ),
      update: vi.fn(async (values: Row) => {
        for (const row of rows) {
          if (matches(row, where)) Object.assign(row, values);
        }
      }),
    })),
    create: vi.fn(async (values: Row) => {
      const row = { id: values.id ?? `gen_${nextId++}`, ...values };
      rows.push(row);
      return row;
    }),
  };
}

function makePrisma(seed: {
  products?: Row[];
  packages?: Row[];
  categories?: Row[];
} = {}) {
  const models = {
    Product: createModel(seed.products ?? []),
    HostingPackage: createModel(seed.packages ?? []),
    ProductCategory: createModel(seed.categories ?? []),
    PriceHistory: createModel([]),
  };
  const prisma = {
    orm: models,
    transaction: vi.fn(async (fn: (tx: any) => Promise<unknown>) =>
      fn({ orm: models }),
    ),
  };
  return {
    prisma: prisma as unknown as PrismaService,
    models,
    transaction: prisma.transaction,
  };
}

function productRow(overrides: Row = {}): Row {
  return {
    id: 'prod_1',
    slug: 'v-student',
    name: 'V-Student',
    description: 'Student projects',
    shortDescription: '3 GB NVMe',
    categoryId: 'cat_1',
    basePriceDzd: '1990',
    promoPriceDzd: null,
    promoStartsAt: null,
    promoEndsAt: null,
    billingPeriod: 'year',
    features: { specsSummary: '3 GB NVMe' },
    specs: {
      category: 'Shared Hosting',
      provider: 'Plus Datacenter DZ',
      supplierCostDzd: 650,
      activeSubscribers: 89,
      popular: false,
      audience: { en: 'Students', fr: 'Étudiants' },
      comparisonNote: { en: 'No equivalent', fr: 'Aucun équivalent' },
    },
    isActive: true,
    deletedAt: null,
    deletedBy: null,
    sortOrder: 0,
    ...overrides,
  };
}

function packageRow(overrides: Row = {}): Row {
  return {
    id: 'pkg_1',
    productId: 'prod_1',
    diskLimitGb: 3,
    bandwidthLimitGb: 100,
    websitesLimit: 3,
    mailboxesLimit: 5,
    databasesLimit: 2,
    subdomainsLimit: 3,
    ftpAccountsLimit: 3,
    inodesLimit: 50000,
    providerPackageName: null,
    nodejsIncluded: false,
    redisIncluded: false,
    sslIncluded: true,
    backupIncluded: true,
    ...overrides,
  };
}

describe('CatalogService', () => {
  it('falls back to static defaults when no hosting packages exist', async () => {
    const { prisma } = makePrisma();
    const service = new CatalogService(prisma);

    const result = await service.getPublicCatalog();

    expect(result.source).toBe('defaults');
    expect(result.plans).toEqual(HOSTING_PLANS);
    expect(result.notice).toEqual(HOSTING_CATALOG_DISCLAIMER);
  });

  it('builds plans from database Product and HostingPackage rows', async () => {
    const { prisma } = makePrisma({
      categories: [{ id: 'cat_1', name: 'Shared Hosting' }],
      products: [
        productRow(),
        productRow({
          id: 'prod_2',
          slug: 'v-start',
          name: 'V-Start',
          basePriceDzd: '3900',
          specs: {
            category: 'Shared Hosting',
            supplierCostDzd: 1300,
            activeSubscribers: 74,
            popular: false,
          },
        }),
      ],
      packages: [
        packageRow(),
        packageRow({
          id: 'pkg_2',
          productId: 'prod_2',
          diskLimitGb: 20,
          mailboxesLimit: 15,
          databasesLimit: 10,
          subdomainsLimit: 15,
          inodesLimit: 150000,
          nodejsIncluded: true,
          redisIncluded: false,
        }),
      ],
    });
    const service = new CatalogService(prisma);

    const result = await service.getPlans();

    expect(result.source).toBe('database');
    expect(result.plans).toHaveLength(2);
    expect(result.plans[0]).toMatchObject({
      id: 'v-student',
      name: 'V-Student',
      priceDzd: 1990,
      billingPeriod: 'year',
      specs: {
        diskGb: 3,
        bandwidthGb: 100,
        websites: 3,
        mailboxes: 5,
        databases: 2,
        subdomains: 3,
        ftpAccounts: 3,
        inodes: 50000,
        php: true,
        nodejs: false,
        redis: false,
        ssl: true,
        backups: true,
      },
    });
    expect(result.plans[1].specs).toMatchObject({
      diskGb: 20,
      mailboxes: 15,
      databases: 10,
      subdomains: 15,
      inodes: 150000,
      nodejs: true,
      redis: false,
    });
  });

  it('excludes inactive and deleted products from the public catalog by default', async () => {
    const { prisma } = makePrisma({
      categories: [{ id: 'cat_1', name: 'Shared Hosting' }],
      products: [
        productRow(),
        productRow({ id: 'prod_2', slug: 'v-start', isActive: false }),
        productRow({
          id: 'prod_3',
          slug: 'v-pro',
          deletedAt: new Date(),
        }),
      ],
      packages: [
        packageRow(),
        packageRow({ id: 'pkg_2', productId: 'prod_2' }),
        packageRow({ id: 'pkg_3', productId: 'prod_3' }),
      ],
    });
    const service = new CatalogService(prisma);

    const publicResult = await service.getPlans();
    const adminResult = await service.getPlans({ includeInactive: true });

    expect(publicResult.plans.map((p) => p.id)).toEqual(['v-student']);
    expect(adminResult.plans.map((p) => p.id)).toEqual([
      'v-student',
      'v-start',
    ]);
  });

  it('creates a Product and HostingPackage row in one transaction', async () => {
    const { prisma, models, transaction } = makePrisma({
      categories: [{ id: 'cat_1', name: 'Shared Hosting' }],
    });
    const service = new CatalogService(prisma);

    const result = await service.createProduct({
      name: 'V-Test',
      category: 'Shared Hosting',
      sellingPriceDzd: 2500,
      supplierCostDzd: 900,
      billingPeriod: 'year',
      providerName: 'Plus Datacenter DZ',
      description: 'A test package',
      specsSummary: '10 GB NVMe',
      diskGb: 10,
      bandwidthGb: 320,
      websites: 7,
      mailboxes: 12,
      databases: 4,
      subdomains: 6,
      ftpAccounts: 8,
      inodes: 120000,
      nodejs: true,
      redis: false,
      ssl: true,
      backups: true,
      popular: true,
      audience: { en: 'Testers', fr: 'Testeurs' },
      comparisonNote: { en: 'Test note', fr: 'Note de test' },
      providerPackageName: 'virtanis_custom',
    });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      message: 'Package V-Test created.',
      data: { productId: 'v-test' },
    });
    expect(models.Product.rows).toHaveLength(1);
    expect(models.Product.rows[0]).toMatchObject({
      name: 'V-Test',
      slug: 'v-test',
      billingPeriod: 'year',
      basePriceDzd: '2500',
      isActive: true,
      features: { specsSummary: '10 GB NVMe' },
    });
    expect(models.Product.rows[0].specs).toMatchObject({
      category: 'Shared Hosting',
      provider: 'Plus Datacenter DZ',
      supplierCostDzd: 900,
      popular: true,
      audience: { en: 'Testers', fr: 'Testeurs' },
      comparisonNote: { en: 'Test note', fr: 'Note de test' },
    });
    expect(models.HostingPackage.rows).toHaveLength(1);
    expect(models.HostingPackage.rows[0]).toMatchObject({
      productId: models.Product.rows[0].id,
      diskLimitGb: 10,
      bandwidthLimitGb: 320,
      websitesLimit: 7,
      mailboxesLimit: 12,
      databasesLimit: 4,
      subdomainsLimit: 6,
      ftpAccountsLimit: 8,
      inodesLimit: 120000,
      providerPackageName: 'virtanis_custom',
      nodejsIncluded: true,
      redisIncluded: false,
      sslIncluded: true,
      backupIncluded: true,
    });
  });

  it('validates required product fields', async () => {
    const { prisma } = makePrisma();
    const service = new CatalogService(prisma);

    await expect(service.createProduct({ sellingPriceDzd: 1000 })).rejects.toThrow(
      'Package name is required.',
    );
    await expect(service.createProduct({ name: 'V-Test', sellingPriceDzd: 0 })).rejects.toThrow(
      'Selling price must be a positive number.',
    );
  });

  it('updates an existing product and package limits', async () => {
    const { prisma, models } = makePrisma({
      categories: [{ id: 'cat_1', name: 'Shared Hosting' }],
      products: [productRow()],
      packages: [packageRow()],
    });
    const service = new CatalogService(prisma);

    const result = await service.updateProduct('v-student', {
      name: 'V-Student Plus',
      sellingPriceDzd: 2500,
      supplierCostDzd: 800,
      diskGb: 6,
      bandwidthGb: 250,
      websites: 9,
      mailboxes: 8,
      databases: 3,
      subdomains: 4,
      ftpAccounts: 5,
      inodes: 80000,
      providerPackageName: 'virtanis_student_plus',
      nodejs: true,
      redis: true,
      ssl: false,
      backups: false,
      popular: true,
      specsSummary: '6 GB NVMe',
    });

    expect(result).toEqual({
      message: 'Package V-Student Plus updated.',
      data: { productId: 'v-student' },
    });
    expect(models.Product.rows[0]).toMatchObject({
      name: 'V-Student Plus',
      basePriceDzd: '2500',
      shortDescription: '6 GB NVMe',
    });
    expect(models.Product.rows[0].specs).toMatchObject({
      supplierCostDzd: 800,
      popular: true,
    });
    expect(models.HostingPackage.rows[0]).toMatchObject({
      diskLimitGb: 6,
      bandwidthLimitGb: 250,
      websitesLimit: 9,
      mailboxesLimit: 8,
      databasesLimit: 3,
      subdomainsLimit: 4,
      ftpAccountsLimit: 5,
      inodesLimit: 80000,
      providerPackageName: 'virtanis_student_plus',
      nodejsIncluded: true,
      redisIncluded: true,
      sslIncluded: false,
      backupIncluded: false,
    });
    expect(models.PriceHistory.rows).toHaveLength(1);
    expect(models.PriceHistory.rows[0]).toMatchObject({
      productId: 'prod_1',
      oldPriceDzd: '1990',
      newPriceDzd: '2500',
    });
  });

  it('creates a missing HostingPackage row when updating a product without one', async () => {
    const { prisma, models } = makePrisma({
      products: [productRow()],
    });
    const service = new CatalogService(prisma);

    await service.updateProduct('v-student', { diskGb: 9 });

    expect(models.HostingPackage.rows).toHaveLength(1);
    expect(models.HostingPackage.rows[0]).toMatchObject({
      productId: 'prod_1',
      diskLimitGb: 9,
    });
  });

  it('toggles product availability', async () => {
    const { prisma, models } = makePrisma({
      products: [productRow()],
      packages: [packageRow()],
    });
    const service = new CatalogService(prisma);

    const disabled = await service.toggleProduct('v-student');
    expect(disabled).toEqual({
      message: 'V-Student disabled.',
      data: { productId: 'v-student', enabled: false },
    });
    expect(models.Product.rows[0].isActive).toBe(false);

    const enabled = await service.toggleProduct('v-student');
    expect(enabled.data).toEqual({ productId: 'v-student', enabled: true });
    expect(models.Product.rows[0].isActive).toBe(true);
  });

  it('uses an active promotion as the effective catalog price', async () => {
    const now = Date.now();
    const { prisma } = makePrisma({
      products: [
        productRow({
          promoPriceDzd: '1490',
          promoStartsAt: new Date(now - 60_000),
          promoEndsAt: new Date(now + 86_400_000),
        }),
      ],
      packages: [packageRow()],
    });
    const service = new CatalogService(prisma);

    const [{ plans }] = await Promise.all([service.getPlans()]);
    expect(plans[0].priceDzd).toBe(1490);
    expect(plans[0].originalPriceDzd).toBe(1990);
    expect(plans[0].promoEndsAt).toBeTruthy();
  });

  it('ignores expired and not-yet-started promotions', async () => {
    const now = Date.now();
    const { prisma } = makePrisma({
      products: [
        productRow({
          id: 'prod_1',
          slug: 'v-student',
          promoPriceDzd: '1490',
          promoStartsAt: new Date(now - 172_800_000),
          promoEndsAt: new Date(now - 60_000),
        }),
        productRow({
          id: 'prod_2',
          slug: 'v-start',
          basePriceDzd: '3900',
          promoPriceDzd: '2990',
          promoStartsAt: new Date(now + 172_800_000),
          promoEndsAt: new Date(now + 259_200_000),
        }),
      ],
      packages: [
        packageRow(),
        packageRow({ id: 'pkg_2', productId: 'prod_2' }),
      ],
    });
    const service = new CatalogService(prisma);

    const { plans } = await service.getPlans();
    expect(plans.map((p) => p.priceDzd)).toEqual([1990, 3900]);
    expect(plans.every((p) => p.originalPriceDzd === undefined)).toBe(true);
  });

  it('resolves a configured provider package mapping for a plan', async () => {
    const { prisma } = makePrisma({
      products: [productRow()],
      packages: [
        packageRow({
          providerPackageName: 'virtanis_student_custom',
          bandwidthLimitGb: 180,
          websitesLimit: 4,
          ftpAccountsLimit: 6,
        }),
      ],
    });
    const service = new CatalogService(prisma);

    expect(await service.resolveProviderPackageName('v-student')).toBe(
      'virtanis_student_custom',
    );
    const plan = await service.findPlan('v-student');
    const mapping = await service.resolvePanelPackageMapping(plan!);
    expect(mapping).toMatchObject({
      packageName: 'virtanis_student_custom',
      bandwidthGb: 180,
      websites: 4,
      ftpAccounts: 6,
    });
  });

  it('archives and restores a product while hiding archived plans', async () => {
    const { prisma, models } = makePrisma({
      products: [productRow()],
      packages: [packageRow()],
    });
    const service = new CatalogService(prisma);

    const archived = await service.archiveProduct('v-student', {
      actorId: 13,
    });
    expect(archived.data).toEqual({ productId: 'v-student', archived: true });
    expect(models.Product.rows[0]).toMatchObject({
      isActive: false,
      deletedBy: 13,
    });
    expect(models.Product.rows[0].deletedAt).toBeTruthy();

    expect((await service.getPlans()).plans).toEqual(HOSTING_PLANS);
    expect((await service.getPlans({ includeInactive: true })).plans).toEqual(
      HOSTING_PLANS,
    );
    await expect(service.toggleProduct('v-student')).rejects.toThrow(
      /archived/i,
    );

    const restored = await service.restoreProduct('v-student');
    expect(restored).toMatchObject({
      data: { productId: 'v-student', archived: false, enabled: false },
    });
    expect(models.Product.rows[0]).toMatchObject({
      deletedAt: null,
      deletedBy: null,
      isActive: false,
    });
    expect((await service.getPlans()).plans).toEqual(HOSTING_PLANS);
    expect((await service.getPlans({ includeInactive: true })).plans).toHaveLength(1);
  });

  it('validates and clears promotional pricing updates', async () => {
    const { prisma, models } = makePrisma({
      products: [productRow()],
      packages: [packageRow()],
    });
    const service = new CatalogService(prisma);

    await expect(
      service.updateProduct('v-student', {
        promoPriceDzd: 2500,
      }),
    ).rejects.toThrow(/lower than the selling price/i);

    await service.updateProduct('v-student', {
      promoPriceDzd: 1490,
      promoStartsAt: '2026-12-01',
      promoEndsAt: '2026-12-31',
    });
    expect(models.Product.rows[0]).toMatchObject({
      promoPriceDzd: '1490',
    });
    expect(models.Product.rows[0].promoStartsAt).toBeTruthy();
    expect(models.Product.rows[0].promoEndsAt).toBeTruthy();

    await service.updateProduct('v-student', { promoPriceDzd: null });
    expect(models.Product.rows[0].promoPriceDzd).toBeNull();
    expect(models.Product.rows[0].promoStartsAt).toBeNull();
    expect(models.Product.rows[0].promoEndsAt).toBeNull();
  });

  it('calculates estimated margin with operational cost and payment fee', () => {
    const result = calculateEstimatedMargin(1990, 650, 200, 150);
    expect(result.marginDzd).toBe(1340);
    expect(result.marginPercent).toBe(67);
    expect(result.operationalCostDzd).toBe(200);
    expect(result.paymentProcessingFeeDzd).toBe(150);
    expect(result.netProfitDzd).toBe(990);
    expect(result.netMarginPercent).toBe(50);
  });

  it('calculates estimated margin with zero operational cost and fee', () => {
    const result = calculateEstimatedMargin(3900, 1300);
    expect(result.marginDzd).toBe(2600);
    expect(result.marginPercent).toBe(67);
    expect(result.operationalCostDzd).toBe(0);
    expect(result.paymentProcessingFeeDzd).toBe(0);
    expect(result.netProfitDzd).toBe(2600);
    expect(result.netMarginPercent).toBe(67);
  });

  it('creates a product with operational cost and payment processing fee in specs', async () => {
    const { prisma, models } = makePrisma({
      categories: [{ id: 'cat_1', name: 'Shared Hosting' }],
    });
    const service = new CatalogService(prisma);

    await service.createProduct({
      name: 'V-Test',
      category: 'Shared Hosting',
      sellingPriceDzd: 2500,
      supplierCostDzd: 900,
      operationalCostDzd: 300,
      paymentProcessingFeeDzd: 200,
      billingPeriod: 'year',
      providerName: 'Plus Datacenter DZ',
      description: 'A test package',
      specsSummary: '10 GB NVMe',
      diskGb: 10,
      bandwidthGb: 320,
      websites: 7,
      mailboxes: 12,
      databases: 4,
      subdomains: 6,
      ftpAccounts: 8,
      inodes: 120000,
      nodejs: true,
      redis: false,
      ssl: true,
      backups: true,
      popular: true,
      audience: { en: 'Testers', fr: 'Testeurs' },
      comparisonNote: { en: 'Test note', fr: 'Note de test' },
      providerPackageName: 'virtanis_custom',
    });

    expect(models.Product.rows[0].specs).toMatchObject({
      supplierCostDzd: 900,
      operationalCostDzd: 300,
      paymentProcessingFeeDzd: 200,
    });
  });

  it('preserves operational cost and payment fee when updating a product', async () => {
    const { prisma, models } = makePrisma({
      categories: [{ id: 'cat_1', name: 'Shared Hosting' }],
      products: [productRow()],
      packages: [packageRow()],
    });
    const service = new CatalogService(prisma);

    await service.updateProduct('v-student', {
      operationalCostDzd: 400,
      paymentProcessingFeeDzd: 250,
    });

    expect(models.Product.rows[0].specs).toMatchObject({
      operationalCostDzd: 400,
      paymentProcessingFeeDzd: 250,
    });
  });
});
