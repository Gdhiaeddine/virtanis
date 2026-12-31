import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service.js';
import { providerError } from './provider-errors.js';

export type ProviderSelectionKind = 'hosting' | 'vps' | 'dns';

const PLUS_KINDS = new Set([
  'plus_datacenter',
  'plus-datacenter',
  'plusdatacenter',
  'whm',
]);

function providerKindOf(row: any): string {
  return String(row.providerKind ?? '').trim().toLowerCase();
}

function providerTypeOf(row: any): string {
  return String(row.type ?? '').trim().toLowerCase();
}

/**
 * Explicit provider selection.
 *
 * Every processor and provisioning step asks for a provider by capability
 * kind instead of taking `providers[0]`. A provider is only eligible when it
 * matches the requested kind, is connected, healthy and not in maintenance.
 * A caller that already owns a provider binding (for example an existing
 * service's `providerId`) can restrict the selection to that provider.
 */
@Injectable()
export class ProviderSelectionService {
  constructor(private readonly prisma: PrismaService) {}

  matchesKind(row: any, kind: ProviderSelectionKind): boolean {
    const providerKind = providerKindOf(row);
    const providerType = providerTypeOf(row);

    if (kind === 'hosting') {
      return (
        providerType.includes('web hosting') ||
        providerType.includes('shared web') ||
        providerType === 'hosting' ||
        providerType === 'shared hosting' ||
        providerKind === 'hestiacp' ||
        providerKind === 'cyberpanel' ||
        providerKind === 'directadmin' ||
        providerKind === 'sandbox' ||
        PLUS_KINDS.has(providerKind)
      );
    }

    if (kind === 'vps') {
      return (
        providerType.includes('kvm') ||
        providerType.includes('cloud') ||
        providerType === 'vps' ||
        providerKind.includes('proxmox') ||
        providerKind === 'kvm' ||
        providerKind === 'vps'
      );
    }

    return (
      providerType.includes('domain registrar') ||
      providerType.includes('dns') ||
      providerKind.includes('dns') ||
      providerKind.includes('registrar') ||
      providerKind.includes('cloudflare') ||
      providerKind.includes('powerdns')
    );
  }

  isPlusProvider(row: any): boolean {
    return PLUS_KINDS.has(providerKindOf(row));
  }

  private hasCapacity(
    row: {
      activeServices?: number | null;
      maxAccounts?: number | null;
      allocatedStorageGb?: number | null;
      maxStorageGb?: number | null;
    },
    requiredDiskGb = 0,
  ): boolean {
    if (row.maxAccounts != null) {
      const max = Number(row.maxAccounts);
      if (!Number.isFinite(max) || max <= 0) return false;
      if (Number(row.activeServices ?? 0) >= max) return false;
    }
    if (row.maxStorageGb != null) {
      const maxStorage = Number(row.maxStorageGb);
      if (!Number.isFinite(maxStorage) || maxStorage <= 0) return false;
      const usedStorage = Number(row.allocatedStorageGb ?? 0);
      if (usedStorage + Math.max(0, Number(requiredDiskGb ?? 0)) > maxStorage) {
        return false;
      }
    }
    return true;
  }

  private serverEligible(server: any, requiredDiskGb = 0): boolean {
    if (!server) return false;
    if (server.status === 'Offline' || server.status === 'Maintenance') {
      return false;
    }
    if (server.acceptingOrders === false) return false;
    return this.hasCapacity(server, requiredDiskGb);
  }

  private utilizationScore(row: {
    activeServices?: number | null;
    maxAccounts?: number | null;
    allocatedStorageGb?: number | null;
    maxStorageGb?: number | null;
  }): number {
    const active = Number(row.activeServices ?? 0);
    const accountRatio =
      row.maxAccounts != null && Number(row.maxAccounts) > 0
        ? active / Number(row.maxAccounts)
        : active / 10_000;
    const usedStorage = Number(row.allocatedStorageGb ?? 0);
    const storageRatio =
      row.maxStorageGb != null && Number(row.maxStorageGb) > 0
        ? usedStorage / Number(row.maxStorageGb)
        : 0;
    return Math.max(accountRatio, storageRatio);
  }

  async selectServerForProvider(
    providerId: number,
    requiredDiskGb = 0,
  ): Promise<any | null> {
    const servers = await this.prisma.orm.ProviderServer.where({
      providerId,
    }).all();
    const eligible = servers
      .filter((s: any) => this.serverEligible(s, requiredDiskGb))
      .sort((a: any, b: any) => {
        const diff = this.utilizationScore(a) - this.utilizationScore(b);
        if (diff !== 0) return diff;
        const activeDiff =
          Number(a.activeServices ?? 0) - Number(b.activeServices ?? 0);
        if (activeDiff !== 0) return activeDiff;
        return a.id - b.id;
      });
    return eligible[0] ?? null;
  }

  async selectProvider(
    kind: ProviderSelectionKind,
    options: { providerId?: number; requiredDiskGb?: number } = {},
  ): Promise<any> {
    const providers = await this.prisma.orm.HostingProvider.where({}).all();

    if (options.providerId !== undefined) {
      const bound = providers.find(
        (row: any) =>
          row.id === options.providerId &&
          this.matchesKind(row, kind) &&
          !row.maintenanceMode &&
          row.connectionStatus === 'Online' &&
          row.apiStatus === 'Healthy',
      );
      if (!bound) {
        throw providerError(
          'PROVIDER_UNAVAILABLE',
          `No healthy, online provider #${options.providerId} is available (kind: ${kind}).`,
        );
      }
      return bound;
    }

    const allServers = await this.prisma.orm.ProviderServer.where({}).all();
    const serversByProvider = new Map<number, any[]>();
    for (const srv of allServers) {
      const list = serversByProvider.get(srv.providerId) ?? [];
      list.push(srv);
      serversByProvider.set(srv.providerId, list);
    }

    const healthyMatching = providers
      .filter((row: any) => this.matchesKind(row, kind))
      .filter(
        (row: any) =>
          !row.maintenanceMode &&
          row.connectionStatus === 'Online' &&
          row.apiStatus === 'Healthy',
      );

    const requiredDiskGb = Number(options.requiredDiskGb ?? 0);
    const candidates = healthyMatching
      .filter((row: any) => {
        if (row.acceptingOrders === false) return false;
        if (!this.hasCapacity(row, requiredDiskGb)) return false;
        const linkedServers = serversByProvider.get(row.id) ?? [];
        if (
          linkedServers.length > 0 &&
          !linkedServers.some((srv) => this.serverEligible(srv, requiredDiskGb))
        ) {
          return false;
        }
        return true;
      })
      .sort((a: any, b: any) => {
        const diff = this.utilizationScore(a) - this.utilizationScore(b);
        if (diff !== 0) return diff;
        const activeDiff =
          Number(a.activeServices ?? 0) - Number(b.activeServices ?? 0);
        if (activeDiff !== 0) return activeDiff;
        return a.id - b.id;
      });

    const selected = candidates[0];
    if (!selected) {
      if (healthyMatching.length > 0) {
        throw providerError(
          'PROVIDER_UNAVAILABLE',
          `All healthy ${kind} providers are either paused or at maximum account capacity.`,
        );
      }
      throw providerError(
        'PROVIDER_UNAVAILABLE',
        `No healthy, online any ${kind} provider is available (kind: ${kind}).`,
      );
    }
    return selected;
  }

  async selectProviderId(
    kind: ProviderSelectionKind,
    options: { providerId?: number } = {},
  ): Promise<number> {
    const provider = await this.selectProvider(kind, options);
    return provider.id;
  }
}
