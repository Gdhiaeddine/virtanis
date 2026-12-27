import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service.js';
import { providerError } from './provider-errors.js';

export type RegistrarSelectionKind = 'registrar';

const REGISTRAR_TYPES = new Set([
  'domain registrar',
  'registrar',
  'domain_registrar',
]);

function providerTypeOf(row: any): string {
  return String(row.type ?? '').trim().toLowerCase();
}

function providerKindOf(row: any): string {
  return String(row.providerKind ?? '').trim().toLowerCase();
}

/**
 * Explicit registrar selection.
 *
 * Every domain operation asks for a registrar by capability instead of taking
 * `registrars[0]`. A registrar is only eligible when it matches the registrar
 * type, is connected, healthy and not in maintenance.
 */
@Injectable()
export class RegistrarSelectionService {
  constructor(private readonly prisma: PrismaService) {}

  matchesRegistrar(row: any): boolean {
    const providerType = providerTypeOf(row);
    const providerKind = providerKindOf(row);
    return (
      REGISTRAR_TYPES.has(providerType) ||
      REGISTRAR_TYPES.has(providerKind) ||
      providerType.includes('domain registrar') ||
      providerKind.includes('registrar')
    );
  }

  async selectRegistrar(options: { providerId?: number } = {}): Promise<any> {
    const providers = await this.prisma.orm.HostingProvider.where({}).all();

    const candidates = providers
      .filter((row: any) => this.matchesRegistrar(row))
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
          ? `registrar #${options.providerId}`
          : 'any registrar';
      throw providerError(
        'PROVIDER_UNAVAILABLE',
        `No healthy, online ${target} is available for domain operations.`,
      );
    }
    return selected;
  }

  async selectRegistrarId(options: { providerId?: number } = {}): Promise<number> {
    const registrar = await this.selectRegistrar(options);
    return registrar.id;
  }
}
