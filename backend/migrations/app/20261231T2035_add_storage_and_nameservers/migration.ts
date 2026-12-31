#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/2189241ccc3aeea86a3c745ca4b0de7959ba466c64d60d42a962fd7e8612659c/contract';
import startContract from '../../snapshots/2189241ccc3aeea86a3c745ca4b0de7959ba466c64d60d42a962fd7e8612659c/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/69fed33a7ca88e348c8f1ea06b2894d75cb5af0f2e61193c0ae77ce28805cc85/contract';
import endContract from '../../snapshots/69fed33a7ca88e348c8f1ea06b2894d75cb5af0f2e61193c0ae77ce28805cc85/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'HostingProvider',
        column: col('allocatedStorageGb', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'HostingProvider',
        column: col('maxStorageGb', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'HostingProvider',
        column: col('nameservers', 'json', { codecRef: { codecId: 'pg/json@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ProviderServer',
        column: col('allocatedStorageGb', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'ProviderServer',
        column: col('maxStorageGb', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
