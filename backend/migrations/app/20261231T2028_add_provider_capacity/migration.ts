#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/2189241ccc3aeea86a3c745ca4b0de7959ba466c64d60d42a962fd7e8612659c/contract';
import endContract from '../../snapshots/2189241ccc3aeea86a3c745ca4b0de7959ba466c64d60d42a962fd7e8612659c/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/4b10ed8bc4a86951305cf14d4964e2cb70963cca376441daabddc3e14942467c/contract';
import startContract from '../../snapshots/4b10ed8bc4a86951305cf14d4964e2cb70963cca376441daabddc3e14942467c/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'HostingProvider',
        column: col('acceptingOrders', 'bool', {
          notNull: true,
          default: lit(true),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'HostingProvider',
        column: col('maxAccounts', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ProviderServer',
        column: col('maxAccounts', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Registrar',
        column: col('acceptingOrders', 'bool', {
          notNull: true,
          default: lit(true),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Registrar',
        column: col('maxAccounts', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
