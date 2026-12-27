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

  async selectProvider(
    kind: ProviderSelectionKind,
    options: { providerId?: number } = {},
  ): Promise<any> {
    const providers = await this.prisma.orm.HostingProvider.where({}).all();

    const candidates = providers
      .filter((row: any) => this.matchesKind(row, kind))
      .filter((row: any) => {
        // A bound provider id only narrows the eligible pool; it never
        // bypasses maintenance or health checks.
        if (options.providerId !== undefined && row.id !== options.providerId) {
          return false;
        }
        return (
          !row.maintenanceMode &&
          row.connectionStatus === 'Online' &&
          row.apiStatus === 'Healthy'
        );
      })
      .sort((a: any, b: any) => a.id - b.id);

    const selected = candidates[0];
    if (!selected) {
      const target =
        options.providerId !== undefined
          ? `provider #${options.providerId}`
          : `any ${kind} provider`;
      throw providerError(
        'PROVIDER_UNAVAILABLE',
        `No healthy, online ${target} is available (kind: ${kind}).`,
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
