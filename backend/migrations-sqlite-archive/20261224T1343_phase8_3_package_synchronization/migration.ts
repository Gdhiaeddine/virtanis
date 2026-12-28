#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/83347caa244e6764cb917a5cd3ee7400471db30192f41232061b41b54bd77d27/contract';
import endContract from '../../snapshots/83347caa244e6764cb917a5cd3ee7400471db30192f41232061b41b54bd77d27/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e9792ed41c3cd73b758d2ed120954de00855f70ff5a51e0bc88b6435975149ef/contract';
import startContract from '../../snapshots/e9792ed41c3cd73b758d2ed120954de00855f70ff5a51e0bc88b6435975149ef/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  foreignKey,
  primaryKey,
  sql,
} from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        table: 'PackageChange',
        columns: [
          col('bandwidthMb', 'INTEGER', {
            notNull: true,
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('changeType', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('changedAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('changedBy', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('diskMb', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('maxDatabases', 'INTEGER', {
            notNull: true,
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('maxEmail', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
          col('maxFtp', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
          col('maxWebsites', 'INTEGER', {
            notNull: true,
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('operationId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('packageName', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('previousValues', 'TEXT', { codecRef: { codecId: 'sqlite/json@1' } }),
          col('providerId', 'INTEGER', {
            notNull: true,
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
        ],
        constraints: [primaryKey(['id']), foreignKey(['providerId'], 'HostingProvider', ['id'])],
      }),
      this.createIndex({
        table: 'PackageChange',
        index: 'PackageChange_changedAt_idx_627a12db',
        columns: ['changedAt'],
      }),
      this.createIndex({
        table: 'PackageChange',
        index: 'PackageChange_providerId_idx_d1904c54',
        columns: ['providerId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
