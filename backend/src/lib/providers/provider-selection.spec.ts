import { describe, expect, it } from 'vitest';
import { ProviderSelectionService } from './provider-selection.service.js';

function makePrismaMock(providers: any[], servers: any[] = []) {
  return {
    orm: {
      HostingProvider: {
        where: () => ({
          all: async () => providers,
        }),
      },
      ProviderServer: {
        where: (filter: { providerId?: number } = {}) => ({
          all: async () =>
            filter.providerId !== undefined
              ? servers.filter((s) => s.providerId === filter.providerId)
              : servers,
        }),
      },
    },
  } as any;
}

describe('ProviderSelectionService (multi-WHM capacity)', () => {
  it('picks the WHM provider with lowest utilization ratio across multiple WHM providers', async () => {
    const providers = [
      {
        id: 1,
        name: 'WHM-1',
        type: 'Web Hosting Panel',
        providerKind: 'plus_datacenter',
        connectionStatus: 'Online',
        apiStatus: 'Healthy',
        maintenanceMode: false,
        acceptingOrders: true,
        activeServices: 8,
        maxAccounts: 10, // 80%
      },
      {
        id: 2,
        name: 'WHM-2',
        type: 'Web Hosting Panel',
        providerKind: 'plus_datacenter',
        connectionStatus: 'Online',
        apiStatus: 'Healthy',
        maintenanceMode: false,
        acceptingOrders: true,
        activeServices: 2,
        maxAccounts: 10, // 20%
      },
    ];
    const svc = new ProviderSelectionService(makePrismaMock(providers));
    const selected = await svc.selectProvider('hosting');
    expect(selected.id).toBe(2);
  });

  it('skips WHM #1 when at maxAccounts and fails over to WHM #2', async () => {
    const providers = [
      {
        id: 1,
        name: 'WHM-1',
        type: 'Web Hosting Panel',
        providerKind: 'whm',
        connectionStatus: 'Online',
        apiStatus: 'Healthy',
        maintenanceMode: false,
        acceptingOrders: true,
        activeServices: 5,
        maxAccounts: 5, // full
      },
      {
        id: 2,
        name: 'WHM-2',
        type: 'Web Hosting Panel',
        providerKind: 'whm',
        connectionStatus: 'Online',
        apiStatus: 'Healthy',
        maintenanceMode: false,
        acceptingOrders: true,
        activeServices: 1,
        maxAccounts: 5,
      },
    ];
    const svc = new ProviderSelectionService(makePrismaMock(providers));
    const selected = await svc.selectProvider('hosting');
    expect(selected.id).toBe(2);
  });

  it('skips providers with acceptingOrders: false or all linked servers full/paused', async () => {
    const providers = [
      {
        id: 1,
        name: 'WHM-Paused',
        type: 'Web Hosting Panel',
        providerKind: 'plus_datacenter',
        connectionStatus: 'Online',
        apiStatus: 'Healthy',
        maintenanceMode: false,
        acceptingOrders: false,
        activeServices: 0,
        maxAccounts: 10,
      },
      {
        id: 2,
        name: 'WHM-ServersFull',
        type: 'Web Hosting Panel',
        providerKind: 'plus_datacenter',
        connectionStatus: 'Online',
        apiStatus: 'Healthy',
        maintenanceMode: false,
        acceptingOrders: true,
        activeServices: 5,
        maxAccounts: 10,
      },
      {
        id: 3,
        name: 'WHM-Available',
        type: 'Web Hosting Panel',
        providerKind: 'plus_datacenter',
        connectionStatus: 'Online',
        apiStatus: 'Healthy',
        maintenanceMode: false,
        acceptingOrders: true,
        activeServices: 3,
        maxAccounts: 10,
      },
    ];
    const servers = [
      {
        id: 10,
        providerId: 2,
        status: 'Online',
        acceptingOrders: true,
        activeServices: 5,
        maxAccounts: 5,
      },
      {
        id: 11,
        providerId: 3,
        status: 'Online',
        acceptingOrders: true,
        activeServices: 3,
        maxAccounts: 10,
      },
    ];
    const svc = new ProviderSelectionService(makePrismaMock(providers, servers));
    const selected = await svc.selectProvider('hosting');
    expect(selected.id).toBe(3);
  });

  it('throws PROVIDER_UNAVAILABLE when all healthy WHM providers are full', async () => {
    const providers = [
      {
        id: 1,
        name: 'WHM-1',
        type: 'Web Hosting Panel',
        providerKind: 'plus_datacenter',
        connectionStatus: 'Online',
        apiStatus: 'Healthy',
        maintenanceMode: false,
        acceptingOrders: true,
        activeServices: 10,
        maxAccounts: 10,
      },
    ];
    const svc = new ProviderSelectionService(makePrismaMock(providers));
    await expect(svc.selectProvider('hosting')).rejects.toThrow(
      /maximum account capacity/i,
    );
  });

  it('skips WHM provider when allocatedStorageGb + requiredDiskGb exceeds maxStorageGb', async () => {
    const providers = [
      {
        id: 1,
        name: 'WHM-DiskFull',
        type: 'Web Hosting Panel',
        providerKind: 'plus_datacenter',
        connectionStatus: 'Online',
        apiStatus: 'Healthy',
        maintenanceMode: false,
        acceptingOrders: true,
        activeServices: 2,
        maxAccounts: 100,
        allocatedStorageGb: 480,
        maxStorageGb: 500,
      },
      {
        id: 2,
        name: 'WHM-DiskOk',
        type: 'Web Hosting Panel',
        providerKind: 'plus_datacenter',
        connectionStatus: 'Online',
        apiStatus: 'Healthy',
        maintenanceMode: false,
        acceptingOrders: true,
        activeServices: 10,
        maxAccounts: 100,
        allocatedStorageGb: 100,
        maxStorageGb: 500,
      },
    ];
    const svc = new ProviderSelectionService(makePrismaMock(providers));
    const selected = await svc.selectProvider('hosting', {
      requiredDiskGb: 50,
    });
    expect(selected.id).toBe(2);
  });
});
