import crypto from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';
import { PrismaService } from '../prisma/prisma.service.js';
import { jsonOf, numberOf } from '../prisma/snapshot-sync.js';
import {
  HOSTING_CATALOG_DISCLAIMER,
  HOSTING_PLANS,
  VPS_PLANS,
  isPromotionActive,
  mapHostingPlanToPanelPackage,
  toEpochMs,
  type HostingPlan,
  type Locale,
  type PanelPackageMapping,
} from '../lib/hosting-plans.js';

export interface CatalogProductInput {
  name?: string;
  category?: string;
  description?: string;
  sellingPriceDzd?: number;
  supplierCostDzd?: number;
  /** Estimated operational cost per billing period (DZD). */
  operationalCostDzd?: number;
  /** Estimated payment processing fee per order (DZD). */
  paymentProcessingFeeDzd?: number;
  billingPeriod?: 'year' | 'month';
  providerName?: string;
  specsSummary?: string;
  diskGb?: number;
  bandwidthGb?: number;
  websites?: number;
  mailboxes?: number;
  databases?: number;
  subdomains?: number;
  ftpAccounts?: number;
  inodes?: number;
  nodejs?: boolean;
  redis?: boolean;
  ssl?: boolean;
  backups?: boolean;
  popular?: boolean;
  badge?: Record<Locale, string>;
  audience?: Record<Locale, string>;
  comparisonNote?: Record<Locale, string>;
  /** WHM/provider package name used by provisioning and package sync. */
  providerPackageName?: string | null;
  providerId?: number | string | null;
  /** Promotional selling price; null/0 clears the promotion. */
  promoPriceDzd?: number | null;
  promoStartsAt?: string | null;
  promoEndsAt?: string | null;
  enabled?: boolean;
  /** Set by AdminService from the authenticated session, never trusted from client. */
  changedBy?: string;
  priceChangeReason?: string;
}

export interface HostingCatalogResult {
  plans: HostingPlan[];
  vpsPlans: typeof VPS_PLANS;
  notice: Record<Locale, string>;
  source: 'database' | 'defaults';
}

function slugify(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `plan-${Date.now().toString(36)}`;
}

function normalizeAudience(
  value: unknown,
  fallback: string,
): Record<Locale, string> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    if (typeof record.en === 'string' || typeof record.fr === 'string') {
      return {
        en: typeof record.en === 'string' ? record.en : fallback,
        fr: typeof record.fr === 'string' ? record.fr : fallback,
      };
    }
  }
  return { en: fallback, fr: fallback };
}

function emptyToNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text ? text : null;
}

function parsePromoInstant(
  value: unknown,
  endOfDay = false,
): Temporal.Instant | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Temporal.Instant) return value;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new Error('Promotional pricing date is invalid.');
    }
    return Temporal.Instant.from(value.toISOString());
  }
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return null;
    try {
      if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
        return Temporal.Instant.from(
          `${text}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`,
        );
      }
      return Temporal.Instant.from(text);
    } catch {
      throw new Error('Promotional pricing date is invalid.');
    }
  }
  throw new Error('Promotional pricing date is invalid.');
}

function parsePromoPrice(value: unknown, fallback: number | null): number | null {
  if (value === undefined) return fallback;
  if (value === null || value === '') return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error('Promotional price must be a valid number.');
  }
  if (parsed === 0) return null;
  if (parsed < 0) {
    throw new Error('Promotional price cannot be negative.');
  }
  return parsed;
}

function assertValidPromotion(
  basePriceDzd: number,
  promoPriceDzd: number | null,
  promoStartsAt: Temporal.Instant | null,
  promoEndsAt: Temporal.Instant | null,
): void {
  if (promoPriceDzd !== null) {
    if (promoPriceDzd >= basePriceDzd) {
      throw new Error('Promotional price must be lower than the selling price.');
    }
  }
  if (
    promoStartsAt !== null &&
    promoEndsAt !== null &&
    Temporal.Instant.compare(promoStartsAt, promoEndsAt) >= 0
  ) {
    throw new Error(
      'Promotional pricing end date must be after the start date.',
    );
  }
}

function instantToIso(value: unknown): string | null {
  const ms = toEpochMs(value);
  return ms === null ? null : new Date(ms).toISOString();
}

/**
 * Source of truth for the public hosting catalog. Products configured through
 * the admin panel (Product + HostingPackage rows) override the static defaults
 * once at least one shared-hosting package exists in the database.
 */
@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  private planFromRows(product: any, pkg: any): HostingPlan {
    const specs = jsonOf<Record<string, any>>(product.specs, {});
    const features = jsonOf<Record<string, any>>(product.features, {});
    const fallbackAudience =
      product.description || features.specsSummary || `${product.name} hosting package`;
    const basePriceDzd = numberOf(product.basePriceDzd);
    const promoActive = isPromotionActive(basePriceDzd, {
      promoPriceDzd: product.promoPriceDzd,
      promoStartsAt: product.promoStartsAt,
      promoEndsAt: product.promoEndsAt,
    });
    const priceDzd = promoActive
      ? numberOf(product.promoPriceDzd)
      : basePriceDzd;
    const plan: HostingPlan = {
      id: product.slug,
      name: product.name,
      priceDzd,
      billingPeriod: 'year',
      popular: Boolean(specs.popular ?? features.popular),
      badge: specs.badge ?? features.badge,
      audience: normalizeAudience(
        specs.audience ?? features.audience,
        fallbackAudience,
      ),
      comparisonNote: specs.comparisonNote ?? features.comparisonNote,
      specs: {
        diskGb: numberOf(pkg.diskLimitGb),
        bandwidthGb: numberOf(pkg.bandwidthLimitGb),
        websites: numberOf(pkg.websitesLimit) || numberOf(pkg.subdomainsLimit),
        mailboxes: numberOf(pkg.mailboxesLimit),
        databases: numberOf(pkg.databasesLimit),
        subdomains: numberOf(pkg.subdomainsLimit),
        ftpAccounts: numberOf(pkg.ftpAccountsLimit),
        inodes: numberOf(pkg.inodesLimit),
        php: true,
        nodejs: Boolean(pkg.nodejsIncluded),
        redis: Boolean(pkg.redisIncluded),
        ssl: pkg.sslIncluded !== false,
        backups: pkg.backupIncluded !== false,
      },
    };
    if (promoActive) {
      plan.originalPriceDzd = basePriceDzd;
      const promoEndsAt = instantToIso(product.promoEndsAt);
      if (promoEndsAt) plan.promoEndsAt = promoEndsAt;
    }
    return plan;
  }

  async getPlans(
    opts: { includeInactive?: boolean } = {},
  ): Promise<{ plans: HostingPlan[]; source: 'database' | 'defaults' }> {
    const [products, packages, categories] = await Promise.all([
      this.prisma.orm.Product.where({}).all(),
      this.prisma.orm.HostingPackage.where({}).all(),
      this.prisma.orm.ProductCategory.where({}).all(),
    ]);

    const packageByProduct = new Map<string, any>();
    for (const pkg of packages) packageByProduct.set(pkg.productId, pkg);
    const categoryById = new Map<string, any>();
    for (const category of categories) categoryById.set(category.id, category);

    const defaultOrder = new Map(HOSTING_PLANS.map((plan, index) => [plan.id, index]));
    const dbPlans = products
      .filter((product: any) => {
        if (product.deletedAt) return false;
        if (!opts.includeInactive && !product.isActive) return false;
        const categoryName = categoryById.get(product.categoryId)?.name;
        return (
          packageByProduct.has(product.id) || categoryName === 'Shared Hosting'
        );
      })
      .filter((product: any) => packageByProduct.has(product.id))
      .sort((a: any, b: any) => {
        const left = defaultOrder.get(a.slug) ?? 100 + numberOf(a.sortOrder);
        const right = defaultOrder.get(b.slug) ?? 100 + numberOf(b.sortOrder);
        return left - right;
      })
      .map((product: any) =>
        this.planFromRows(product, packageByProduct.get(product.id)),
      );

    if (dbPlans.length > 0) {
      return { plans: dbPlans, source: 'database' };
    }
    return { plans: HOSTING_PLANS, source: 'defaults' };
  }

  async findPlan(
    planId: string,
    opts: { includeInactive?: boolean } = {},
  ): Promise<HostingPlan | null> {
    const { plans } = await this.getPlans(opts);
    return plans.find((plan) => plan.id === planId) ?? null;
  }

  async getPublicCatalog(): Promise<HostingCatalogResult> {
    const { plans, source } = await this.getPlans();
    return {
      plans,
      vpsPlans: VPS_PLANS,
      notice: HOSTING_CATALOG_DISCLAIMER,
      source,
    };
  }

  /**
   * Resolves the configured WHM/provider package name for a catalog plan.
   * Returns null when no custom mapping is stored (callers fall back to the
   * deterministic `virtanis_<plan>` convention).
   */
  async resolveProviderPackageName(planId: string): Promise<string | null> {
    const product =
      (await this.prisma.orm.Product.where({ slug: planId }).first()) ??
      (await this.prisma.orm.Product.where({ id: planId }).first());
    if (!product) return null;
    const pkg = await this.prisma.orm.HostingPackage.where({
      productId: product.id,
    }).first();
    return emptyToNull(pkg?.providerPackageName);
  }

  /** Maps a catalog plan to its provider package, honoring configured mapping. */
  async resolvePanelPackageMapping(
    plan: HostingPlan,
  ): Promise<PanelPackageMapping> {
    const override = await this.resolveProviderPackageName(plan.id);
    return mapHostingPlanToPanelPackage(plan, override);
  }

  private async resolveCategory(tx: any, name: string) {
    let category = await tx.orm.ProductCategory.where({ name }).first();
    if (!category) {
      category = await tx.orm.ProductCategory.create({
        name,
        label: name,
        sortOrder: 0,
      });
    }
    return category;
  }

  private async resolveProduct(tx: any, productId: string) {
    const product =
      (await tx.orm.Product.where({ slug: productId }).first()) ??
      (await tx.orm.Product.where({ id: productId }).first());
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async createProduct(input: CatalogProductInput) {
    const name = String(input.name ?? '').trim();
    if (!name) throw new Error('Package name is required.');
    const categoryName = String(input.category ?? 'Shared Hosting').trim() || 'Shared Hosting';
    const sellingPriceDzd = Number(input.sellingPriceDzd);
    if (!Number.isFinite(sellingPriceDzd) || sellingPriceDzd <= 0) {
      throw new Error('Selling price must be a positive number.');
    }
    const supplierCostDzd = Math.max(0, Number(input.supplierCostDzd ?? 0));
    if (!Number.isFinite(supplierCostDzd)) {
      throw new Error('Supplier cost must be a valid number.');
    }
    const operationalCostDzd = Math.max(0, Number(input.operationalCostDzd ?? 0));
    if (!Number.isFinite(operationalCostDzd)) {
      throw new Error('Operational cost must be a valid number.');
    }
    const paymentProcessingFeeDzd = Math.max(0, Number(input.paymentProcessingFeeDzd ?? 0));
    if (!Number.isFinite(paymentProcessingFeeDzd)) {
      throw new Error('Payment processing fee must be a valid number.');
    }
    const billingPeriod = input.billingPeriod === 'month' ? 'month' : 'year';
    const providerName = String(input.providerName ?? '').trim();
    const description =
      String(input.description ?? '').trim() || `${categoryName} package`;
    const diskGb = Math.max(0, Number(input.diskGb ?? 3));
    const bandwidthGb = Math.max(
      0,
      Number(input.bandwidthGb ?? Math.max(100, diskGb * 30)),
    );
    const subdomains = Math.max(0, Number(input.subdomains ?? 3));
    const websites = Math.max(0, Number(input.websites ?? Math.max(1, subdomains)));
    const mailboxes = Math.max(0, Number(input.mailboxes ?? 5));
    const databases = Math.max(0, Number(input.databases ?? 2));
    const ftpAccounts = Math.max(
      0,
      Number(input.ftpAccounts ?? subdomains),
    );
    const inodes = Math.max(0, Number(input.inodes ?? 50000));
    const nodejs = Boolean(input.nodejs);
    const redis = Boolean(input.redis);
    const ssl = input.ssl !== false;
    const backups = input.backups !== false;
    const popular = Boolean(input.popular);
    const providerPackageName = emptyToNull(input.providerPackageName);
    const audience = normalizeAudience(input.audience, description);
    const specsSummary = String(
      input.specsSummary ??
        `${diskGb} GB NVMe • ${mailboxes} mailboxes • ${databases} databases • ${inodes.toLocaleString('en-US')} inodes`,
    ).trim();

    const promoPriceDzd = parsePromoPrice(input.promoPriceDzd, null);
    const rawPromoStartsAt = parsePromoInstant(input.promoStartsAt);
    const rawPromoEndsAt = parsePromoInstant(input.promoEndsAt, true);
    const promoStartsAt = promoPriceDzd === null ? null : rawPromoStartsAt;
    const promoEndsAt = promoPriceDzd === null ? null : rawPromoEndsAt;
    assertValidPromotion(
      sellingPriceDzd,
      promoPriceDzd,
      promoStartsAt,
      promoEndsAt,
    );

    const product = await this.prisma.transaction(async (tx) => {
      const category = await this.resolveCategory(tx, categoryName);
      let slug = slugify(name);
      const existingSlug = await tx.orm.Product.where({ slug }).first();
      if (existingSlug) slug = `${slug}-${crypto.randomUUID().slice(0, 4)}`;

      const specsPayload: Record<string, any> = {
        category: categoryName,
        provider: providerName,
        supplierCostDzd,
        operationalCostDzd,
        paymentProcessingFeeDzd,
        activeSubscribers: 0,
        popular,
        audience,
        providerId: input.providerId ?? null,
      };
      if (input.badge !== undefined) specsPayload.badge = input.badge;
      if (input.comparisonNote !== undefined) {
        specsPayload.comparisonNote = input.comparisonNote;
      }

      const created = await tx.orm.Product.create({
        name,
        slug,
        categoryId: category.id,
        description,
        shortDescription: specsSummary,
        billingPeriod,
        basePriceDzd: String(sellingPriceDzd),
        currency: 'DZD',
        promoPriceDzd: promoPriceDzd === null ? null : String(promoPriceDzd),
        promoStartsAt,
        promoEndsAt,
        features: { specsSummary },
        specs: specsPayload as any,
        isActive: input.enabled !== false,
        sortOrder: 0,
      });

      await tx.orm.HostingPackage.create({
        productId: created.id,
        diskLimitGb: diskGb,
        bandwidthLimitGb: bandwidthGb,
        websitesLimit: websites,
        mailboxesLimit: mailboxes,
        databasesLimit: databases,
        subdomainsLimit: subdomains,
        ftpAccountsLimit: ftpAccounts,
        inodesLimit: inodes,
        providerPackageName,
        controlPanel: 'cPanel',
        phpVersions: ['8.3', '8.2', '8.1'],
        nodeVersions: nodejs ? ['22', '20'] : [],
        nodejsIncluded: nodejs,
        redisIncluded: redis,
        sslIncluded: ssl,
        backupIncluded: backups,
      });

      return created;
    });

    return { message: `Package ${product.name} created.`, data: { productId: product.slug } };
  }

  async updateProduct(productId: string, input: CatalogProductInput) {
    const updated = await this.prisma.transaction(async (tx) => {
      const product = await this.resolveProduct(tx, productId);
      const currentSpecs = jsonOf<Record<string, any>>(product.specs, {});
      const features = jsonOf<Record<string, any>>(product.features, {});
      const pkg = await tx.orm.HostingPackage.where({ productId: product.id }).first();

      const nextSpecs: Record<string, any> = { ...currentSpecs };
      if (input.category !== undefined) {
        nextSpecs.category = input.category;
        const category = await this.resolveCategory(tx, input.category);
        await tx.orm.Product.where({ id: product.id }).update({ categoryId: category.id });
      }
      if (input.providerName !== undefined) nextSpecs.provider = input.providerName;
      if (input.supplierCostDzd !== undefined) {
        const cost = Number(input.supplierCostDzd);
        if (!Number.isFinite(cost) || cost < 0) {
          throw new Error('Supplier cost must be a valid number.');
        }
        nextSpecs.supplierCostDzd = cost;
      }
      if (input.operationalCostDzd !== undefined) {
        const opCost = Number(input.operationalCostDzd);
        if (!Number.isFinite(opCost) || opCost < 0) {
          throw new Error('Operational cost must be a valid number.');
        }
        nextSpecs.operationalCostDzd = opCost;
      }
      if (input.paymentProcessingFeeDzd !== undefined) {
        const fee = Number(input.paymentProcessingFeeDzd);
        if (!Number.isFinite(fee) || fee < 0) {
          throw new Error('Payment processing fee must be a valid number.');
        }
        nextSpecs.paymentProcessingFeeDzd = fee;
      }
      if (input.popular !== undefined) nextSpecs.popular = Boolean(input.popular);
      if (input.badge !== undefined) nextSpecs.badge = input.badge;
      if (input.audience !== undefined) nextSpecs.audience = input.audience;
      if (input.comparisonNote !== undefined) nextSpecs.comparisonNote = input.comparisonNote;
      if (input.providerId !== undefined) nextSpecs.providerId = input.providerId;

      const name = input.name !== undefined ? String(input.name).trim() : product.name;
      if (!name) throw new Error('Package name is required.');
      const description =
        input.description !== undefined ? String(input.description).trim() : (product.description ?? '');
      const billingPeriod =
        input.billingPeriod !== undefined ? input.billingPeriod : product.billingPeriod;
      const oldPriceDzd = numberOf(product.basePriceDzd);
      const basePriceDzd =
        input.sellingPriceDzd !== undefined
          ? Number(input.sellingPriceDzd)
          : oldPriceDzd;
      if (!Number.isFinite(basePriceDzd) || basePriceDzd <= 0) {
        throw new Error('Selling price must be a positive number.');
      }
      const isActive = input.enabled !== undefined ? Boolean(input.enabled) : product.isActive;
      const specsSummary =
        input.specsSummary !== undefined
          ? String(input.specsSummary).trim()
          : String(features.specsSummary ?? product.shortDescription ?? '');

      // Promotional pricing: preserve existing values unless explicitly changed;
      // clearing the promo price also clears the validity window.
      const existingPromoPrice =
        product.promoPriceDzd === null || product.promoPriceDzd === undefined
          ? null
          : numberOf(product.promoPriceDzd);
      let promoPriceDzd = parsePromoPrice(
        input.promoPriceDzd,
        existingPromoPrice && existingPromoPrice > 0 ? existingPromoPrice : null,
      );
      let promoStartsAt =
        input.promoStartsAt !== undefined
          ? parsePromoInstant(input.promoStartsAt)
          : parsePromoInstant(product.promoStartsAt);
      let promoEndsAt =
        input.promoEndsAt !== undefined
          ? parsePromoInstant(input.promoEndsAt, true)
          : parsePromoInstant(product.promoEndsAt, true);
      if (promoPriceDzd === null) {
        promoStartsAt = null;
        promoEndsAt = null;
      }
      assertValidPromotion(basePriceDzd, promoPriceDzd, promoStartsAt, promoEndsAt);

      await tx.orm.Product.where({ id: product.id }).update({
        name,
        description,
        shortDescription: specsSummary,
        billingPeriod,
        basePriceDzd: String(basePriceDzd),
        promoPriceDzd: promoPriceDzd === null ? null : String(promoPriceDzd),
        promoStartsAt,
        promoEndsAt,
        isActive,
        features: { ...features, specsSummary },
        specs: nextSpecs,
      });

      const diskGb = Math.max(0, Number(input.diskGb ?? pkg?.diskLimitGb ?? 3));
      const bandwidthGb = Math.max(
        0,
        Number(
          input.bandwidthGb ??
            pkg?.bandwidthLimitGb ??
            Math.max(100, diskGb * 30),
        ),
      );
      const mailboxes = Math.max(0, Number(input.mailboxes ?? pkg?.mailboxesLimit ?? 5));
      const databases = Math.max(0, Number(input.databases ?? pkg?.databasesLimit ?? 2));
      const subdomains = Math.max(0, Number(input.subdomains ?? pkg?.subdomainsLimit ?? 3));
      const pkgWebsites = pkg?.websitesLimit ?? pkg?.subdomainsLimit ?? Math.max(1, subdomains);
      const websites = Math.max(0, Number(input.websites ?? pkgWebsites));
      const ftpAccounts = Math.max(
        0,
        Number(input.ftpAccounts ?? pkg?.ftpAccountsLimit ?? subdomains),
      );
      const inodes = Math.max(0, Number(input.inodes ?? pkg?.inodesLimit ?? 50000));
      const nodejs = input.nodejs !== undefined ? Boolean(input.nodejs) : Boolean(pkg?.nodejsIncluded);
      const redis = input.redis !== undefined ? Boolean(input.redis) : Boolean(pkg?.redisIncluded);
      const ssl = input.ssl !== undefined ? Boolean(input.ssl) : pkg?.sslIncluded !== false;
      const backups =
        input.backups !== undefined ? Boolean(input.backups) : pkg?.backupIncluded !== false;
      const providerPackageName =
        input.providerPackageName !== undefined
          ? emptyToNull(input.providerPackageName)
          : emptyToNull(pkg?.providerPackageName);

      const packageData = {
        diskLimitGb: diskGb,
        bandwidthLimitGb: bandwidthGb,
        websitesLimit: websites,
        mailboxesLimit: mailboxes,
        databasesLimit: databases,
        subdomainsLimit: subdomains,
        ftpAccountsLimit: ftpAccounts,
        inodesLimit: inodes,
        providerPackageName,
        controlPanel: pkg?.controlPanel ?? 'cPanel',
        phpVersions: pkg?.phpVersions ?? ['8.3', '8.2', '8.1'],
        nodeVersions: nodejs
          ? (pkg?.nodeVersions ?? ['22', '20'])
          : [],
        nodejsIncluded: nodejs,
        redisIncluded: redis,
        sslIncluded: ssl,
        backupIncluded: backups,
      };

      if (pkg) {
        await tx.orm.HostingPackage.where({ id: pkg.id }).update(packageData);
      } else {
        await tx.orm.HostingPackage.create({ productId: product.id, ...packageData });
      }

      if (basePriceDzd !== oldPriceDzd) {
        await tx.orm.PriceHistory.create({
          productId: product.id,
          oldPriceDzd: String(oldPriceDzd),
          newPriceDzd: String(basePriceDzd),
          currency: product.currency ?? 'DZD',
          changedBy: input.changedBy ?? null,
          reason: input.priceChangeReason ?? 'Product price updated',
        });
      }

      return { ...product, name, slug: product.slug };
    });

    return { message: `Package ${updated.name} updated.`, data: { productId: updated.slug } };
  }

  async toggleProduct(productId: string) {
    const result = await this.prisma.transaction(async (tx) => {
      const product = await this.resolveProduct(tx, productId);
      if (product.deletedAt) {
        throw new Error('Archived products cannot be toggled. Restore the product first.');
      }
      const enabled = !product.isActive;
      await tx.orm.Product.where({ id: product.id }).update({ isActive: enabled });
      return { product, enabled };
    });
    return {
      message: `${result.product.name} ${result.enabled ? 'enabled' : 'disabled'}.`,
      data: { productId: result.product.slug, enabled: result.enabled },
    };
  }

  /**
   * Archives a product without deleting commercial history. Archived products
   * disappear from the public catalog, checkout, provisioning lookups and new
   * orders while remaining visible to administrators.
   */
  async archiveProduct(
    productId: string,
    opts: { actorId?: string | number } = {},
  ) {
    const result = await this.prisma.transaction(async (tx) => {
      const product = await this.resolveProduct(tx, productId);
      if (product.deletedAt) {
        return { product, alreadyArchived: true };
      }
      const actor = Number(opts.actorId);
      await tx.orm.Product.where({ id: product.id }).update({
        deletedAt: Temporal.Now.instant(),
        deletedBy: Number.isInteger(actor) && actor > 0 ? actor : null,
        isActive: false,
      });
      return { product, alreadyArchived: false };
    });
    return {
      message: result.alreadyArchived
        ? `${result.product.name} is already archived.`
        : `${result.product.name} archived.`,
      data: { productId: result.product.slug, archived: true },
    };
  }

  /** Restores an archived product as disabled so it can be reviewed first. */
  async restoreProduct(productId: string) {
    const result = await this.prisma.transaction(async (tx) => {
      const product = await this.resolveProduct(tx, productId);
      await tx.orm.Product.where({ id: product.id }).update({
        deletedAt: null,
        deletedBy: null,
        isActive: false,
      });
      return { product };
    });
    return {
      message: `${result.product.name} restored (disabled).`,
      data: {
        productId: result.product.slug,
        archived: false,
        enabled: false,
      },
    };
  }
}
