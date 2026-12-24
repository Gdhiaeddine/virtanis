import { ForbiddenException, HttpException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { SessionPayload } from '../auth/session.js';
import { AdminService } from './admin.service.js';
import type { AdminSnapshot } from './admin.types.js';

function makeSnapshot(): AdminSnapshot {
  return {
    currentAdmin: {
      id: '13',
      name: 'Admin',
      email: 'admin@virtanis.net',
      role: 'super_admin',
      roleLabel: 'Super Administrator',
    },
    customers: [],
    groups: [],
    services: [],
    domains: [],
    vps: [],
    emails: [],
    sslCerts: [],
    backups: [],
    orders: [],
    invoices: [],
    verifications: [],
    transactions: [],
    refunds: [],
    products: [],
    coupons: [],
    providers: [],
    hostingServices: [],
    providerOperations: [],
    servers: [],
    provisioningJobs: [],
    dnsZones: [],
    tickets: [],
    departments: [],
    articles: [],
    tasks: [],
    templates: [],
    staff: [
      {
        id: '13',
        name: 'Admin',
        email: 'admin@virtanis.net',
        role: 'super_admin',
        roleLabel: 'Super Administrator',
        mfaEnabled: true,
        lastLogin: '2026-12-24',
        status: 'Active',
      },
    ],
    auditLogs: [],
    integrations: [],
    settings: {
      companyName: 'Virtanis Hosting SARL',
      websiteUrl: 'https://virtanis.net',
      supportEmail: 'support@virtanis.net',
      businessAddress: 'Algiers, Algeria',
      defaultLanguage: 'EN',
      currency: 'DZD',
      dateFormat: 'YYYY-MM-DD',
      timeZone: 'Africa/Algiers (UTC+1)',
      invoicePrefix: 'INV-2026-',
      gracePeriodDays: 7,
      requireAdminMfa: true,
      sessionTimeoutHours: 12,
      maintenanceMode: false,
      maintenanceMessage: '',
      backupSchedule: 'Daily 03:00 UTC',
      backupRetentionDays: 30,
    },
  };
}

const session: SessionPayload = {
  userId: '13',
  email: 'admin@virtanis.net',
  role: 'super_admin',
};

function makeService(catalogOverrides: Record<string, any> = {}) {
  let stored = makeSnapshot();
  const repository = {
    getSnapshot: vi.fn(async () => structuredClone(stored)),
    saveSnapshot: vi.fn(async (snapshot: AdminSnapshot) => {
      stored = structuredClone(snapshot);
    }),
  };
  const catalog = {
    createProduct: vi.fn(async (input: Record<string, unknown>) => ({
      message: `Package ${String(input.name)} created.`,
      data: { productId: 'v-test' },
    })),
    updateProduct: vi.fn(async (productId: string, input: Record<string, unknown>) => ({
      message: `Package ${productId} updated: ${String(input.name ?? '')}`,
      data: { productId },
    })),
    toggleProduct: vi.fn(async (productId: string) => ({
      message: `Package ${productId} toggled.`,
      data: { productId, enabled: false },
    })),
    archiveProduct: vi.fn(async (productId: string) => ({
      message: `Package ${productId} archived.`,
      data: { productId, archived: true },
    })),
    restoreProduct: vi.fn(async (productId: string) => ({
      message: `Package ${productId} restored (disabled).`,
      data: { productId, archived: false, enabled: false },
    })),
    ...catalogOverrides,
  };
  const service = new AdminService(
    repository as never,
    {} as never,
    {} as never,
    undefined,
    catalog as never,
  );
  return { service, repository, catalog, getStored: () => stored };
}

describe('AdminService product catalog actions', () => {
  it('persists product.create through CatalogService and audits with refreshed snapshot', async () => {
    const { service, repository, catalog } = makeService();

    const result = await service.executeAction(
      session,
      {
        action: 'product.create',
        name: 'V-Test',
        category: 'Shared Hosting',
        sellingPriceDzd: 2500,
        supplierCostDzd: 900,
        operationalCostDzd: 300,
        paymentProcessingFeeDzd: 200,
        billingPeriod: 'year',
        providerName: 'Plus Datacenter DZ',
        specsSummary: '10 GB NVMe',
        diskGb: 10,
        mailboxes: 12,
        databases: 4,
        subdomains: 6,
        inodes: 120000,
        nodejs: true,
        redis: false,
        ssl: true,
        backups: true,
        popular: true,
      },
      '127.0.0.1',
    );

    expect(catalog.createProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'product.create',
        name: 'V-Test',
        diskGb: 10,
        inodes: 120000,
        nodejs: true,
        operationalCostDzd: 300,
        paymentProcessingFeeDzd: 200,
      }),
    );
    expect(result).toMatchObject({
      ok: true,
      message: 'Package V-Test created.',
      data: { productId: 'v-test' },
    });
    expect(repository.getSnapshot).toHaveBeenCalledTimes(2);
    expect(repository.saveSnapshot).toHaveBeenCalledTimes(1);
    expect(result.snapshot.auditLogs[0]).toMatchObject({
      action: 'product.create',
      resource: 'Product Catalog',
      result: 'Success',
      details: { name: 'V-Test' },
    });
  });

  it('routes product.update and product.toggle through CatalogService', async () => {
    const { service, catalog } = makeService();

    const updated = await service.executeAction(
      session,
      {
        action: 'product.update',
        productId: 'v-business',
        name: 'V-Business Plus',
        sellingPriceDzd: 9000,
        popular: true,
      },
      '127.0.0.1',
    );
    expect(catalog.updateProduct).toHaveBeenCalledWith(
      'v-business',
      expect.objectContaining({
        action: 'product.update',
        productId: 'v-business',
        name: 'V-Business Plus',
        sellingPriceDzd: 9000,
      }),
    );
    expect(updated.message).toBe('Package v-business updated: V-Business Plus');
    expect(updated.snapshot.auditLogs[0]).toMatchObject({
      action: 'product.update',
      resource: 'Product Catalog',
      result: 'Success',
      details: { productId: 'v-business', name: 'V-Business Plus' },
    });

    const toggled = await service.executeAction(
      session,
      { action: 'product.toggle', productId: 'v-pro' },
      '127.0.0.1',
    );
    expect(catalog.toggleProduct).toHaveBeenCalledWith('v-pro');
    expect(toggled.snapshot.auditLogs[0]).toMatchObject({
      action: 'product.toggle',
      resource: 'Product Catalog',
      result: 'Success',
      details: { productId: 'v-pro' },
    });
  });

  it('routes product.archive and product.restore with actor context and audit', async () => {
    const { service, catalog } = makeService();

    const archived = await service.executeAction(
      session,
      { action: 'product.archive', productId: 'v-pro' },
      '127.0.0.1',
    );
    expect(catalog.archiveProduct).toHaveBeenCalledWith('v-pro', {
      actorId: 13,
    });
    expect(archived.snapshot.auditLogs[0]).toMatchObject({
      action: 'product.archive',
      resource: 'Product Catalog',
      result: 'Success',
      details: { productId: 'v-pro' },
    });

    const restored = await service.executeAction(
      session,
      { action: 'product.restore', productId: 'v-pro' },
      '127.0.0.1',
    );
    expect(catalog.restoreProduct).toHaveBeenCalledWith('v-pro');
    expect(restored.snapshot.auditLogs[0]).toMatchObject({
      action: 'product.restore',
      resource: 'Product Catalog',
      result: 'Success',
      details: { productId: 'v-pro' },
    });
  });

  it('forwards promotional pricing, quotas, and provider mapping to CatalogService', async () => {
    const { service, catalog } = makeService();

    await service.executeAction(
      session,
      {
        action: 'product.update',
        productId: 'v-start',
        bandwidthGb: 600,
        websites: 8,
        ftpAccounts: 12,
        providerPackageName: 'virtanis_start_v2',
        promoPriceDzd: 2990,
        promoStartsAt: '2026-12-01',
        promoEndsAt: '2026-12-31',
      },
      '127.0.0.1',
    );

    expect(catalog.updateProduct).toHaveBeenCalledWith(
      'v-start',
      expect.objectContaining({
        bandwidthGb: 600,
        websites: 8,
        ftpAccounts: 12,
        providerPackageName: 'virtanis_start_v2',
        promoPriceDzd: 2990,
        promoStartsAt: '2026-12-01',
        promoEndsAt: '2026-12-31',
        changedBy: '13',
      }),
    );
  });

  it('records a failed audit entry when catalog validation rejects', async () => {
    const { service, repository, getStored } = makeService({
      createProduct: vi.fn(async () => {
        throw new Error('Selling price must be a positive number.');
      }),
    });

    await expect(
      service.executeAction(
        session,
        {
          action: 'product.create',
          name: 'V-Bad',
          category: 'Shared Hosting',
          sellingPriceDzd: 0,
          supplierCostDzd: 100,
          billingPeriod: 'year',
          providerName: 'Plus Datacenter DZ',
          specsSummary: 'Bad',
        },
        '10.0.0.5',
      ),
    ).rejects.toThrow(HttpException);

    expect(repository.saveSnapshot).toHaveBeenCalledTimes(1);
    expect(getStored().auditLogs[0]).toMatchObject({
      action: 'product.create',
      resource: 'Action Execution',
      result: 'Failed',
      details: { error: 'Selling price must be a positive number.' },
    });
  });

  it('denies product actions for roles without permission and does not call CatalogService', async () => {
    const { service, catalog, repository, getStored } = makeService();

    await expect(
      service.executeAction(
        { ...session, role: 'customer' },
        { action: 'product.toggle', productId: 'v-pro' },
        '10.0.0.5',
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(catalog.toggleProduct).not.toHaveBeenCalled();
    expect(repository.saveSnapshot).toHaveBeenCalledTimes(1);
    expect(getStored().auditLogs[0]).toMatchObject({
      action: 'product.toggle',
      resource: 'RBAC Check',
      result: 'Denied',
    });
  });
});
