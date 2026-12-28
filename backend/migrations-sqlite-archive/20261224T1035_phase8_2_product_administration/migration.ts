#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/6cb4fb0c19f4337100d79ce750b2a61e129dee9fc2451cf587f393858c705869/contract';
import startContract from '../../snapshots/6cb4fb0c19f4337100d79ce750b2a61e129dee9fc2451cf587f393858c705869/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/e9792ed41c3cd73b758d2ed120954de00855f70ff5a51e0bc88b6435975149ef/contract';
import endContract from '../../snapshots/e9792ed41c3cd73b758d2ed120954de00855f70ff5a51e0bc88b6435975149ef/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        table: 'HostingPackage',
        column: {
          name: 'providerPackageName',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'HostingPackage',
        column: {
          name: 'websitesLimit',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: '0' },
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'Product',
        column: {
          name: 'promoEndsAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Product',
        column: {
          name: 'promoPriceDzd',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/decimal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Product',
        column: {
          name: 'promoStartsAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
