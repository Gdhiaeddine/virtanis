#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/1f833d1d6a40d866bf82daa3aee51c09d73895d586db103e65283705d7c2c639/contract';
import endContract from '../../snapshots/1f833d1d6a40d866bf82daa3aee51c09d73895d586db103e65283705d7c2c639/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/20051e20521446c3ccebd8c591c48d65e2972433a6f5b125ade66d1816e06567/contract';
import startContract from '../../snapshots/20051e20521446c3ccebd8c591c48d65e2972433a6f5b125ade66d1816e06567/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  foreignKey,
  lit,
  sql,
  unique,
} from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        table: 'NameserverGlue',
        columns: [
          col('createdAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('hostname', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('ipAddress', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('isActive', 'INTEGER', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('lastVerificationError', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('registrarId', 'INTEGER', {
            notNull: true,
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('verificationStatus', 'TEXT', {
            notNull: true,
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('verifiedAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime-temporal@1' } }),
        ],
        constraints: [
          unique(['registrarId', 'hostname']),
          foreignKey(['registrarId'], 'Registrar', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createIndex({
        table: 'NameserverGlue',
        index: 'NameserverGlue_hostname_idx_05533ba9',
        columns: ['hostname'],
      }),
      this.createIndex({
        table: 'NameserverGlue',
        index: 'NameserverGlue_registrarId_idx_b4520f7d',
        columns: ['registrarId'],
      }),
      this.createIndex({
        table: 'NameserverGlue',
        index: 'NameserverGlue_verificationStatus_idx_d9c050e0',
        columns: ['verificationStatus'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
