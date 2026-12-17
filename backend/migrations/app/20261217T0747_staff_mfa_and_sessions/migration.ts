#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/a973a462480e062ef9eb07597c761e2b683239ee7b2d0f2b01f880a9cba6c880/contract';
import startContract from '../../snapshots/a973a462480e062ef9eb07597c761e2b683239ee7b2d0f2b01f880a9cba6c880/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/ef93c05de59222b91d8896e1d00a56c89d1926fa4bb8c18787fb55f1ece689ef/contract';
import endContract from '../../snapshots/ef93c05de59222b91d8896e1d00a56c89d1926fa4bb8c18787fb55f1ece689ef/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  foreignKey,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        table: 'StaffSession',
        columns: [
          col('browser', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('createdAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('current', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('device', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('expiresAt', 'TEXT', {
            notNull: true,
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('ipAddress', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('lastActivity', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('staffId', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          foreignKey(['staffId'], 'StaffMember', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createIndex({
        table: 'StaffMember',
        index: 'StaffMember_status_idx_e98638ab',
        columns: ['status'],
      }),
      this.createIndex({
        table: 'StaffSession',
        index: 'StaffSession_expiresAt_idx_6b6b8c10',
        columns: ['expiresAt'],
      }),
      this.createIndex({
        table: 'StaffSession',
        index: 'StaffSession_staffId_idx_ce92c64e',
        columns: ['staffId'],
      }),
      this.recreateTable({
        tableName: 'StaffMember',
        contractTable: {
          columns: [
            {
              name: 'createdAt',
              typeSql: 'TEXT',
              default: { kind: 'function', expression: sql`now()` },
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: false,
            },
            {
              name: 'deletedAt',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: true,
            },
            {
              name: 'deletedBy',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: true,
            },
            {
              name: 'email',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'id',
              typeSql: 'INTEGER',
              nullable: false,
              inlineAutoincrementPrimaryKey: true,
            },
            {
              name: 'lastLoginAt',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: true,
            },
            {
              name: 'mfaEnabled',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: true },
              codecRef: { codecId: 'sqlite/boolean@1' },
              nullable: false,
            },
            {
              name: 'name',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'passwordHash',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'role',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'roleLabel',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'status',
              typeSql: 'TEXT',
              default: { kind: 'literal', value: 'Active' },
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'totpPendingEncrypted',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'totpSecretEncrypted',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'updatedAt',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/datetime@1' },
              nullable: false,
            },
            {
              name: 'userId',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: true,
            },
          ],
          primaryKey: { columns: ['id'] },
          uniques: [{ columns: ['email'] }, { columns: ['userId'] }],
          foreignKeys: [
            {
              columns: ['userId'],
              references: { table: 'User', columns: ['id'] },
              onDelete: 'setNull',
            },
          ],
        },
        schemaColumnNames: [
          'createdAt',
          'deletedAt',
          'deletedBy',
          'email',
          'id',
          'lastLoginAt',
          'mfaEnabled',
          'name',
          'role',
          'roleLabel',
          'status',
          'updatedAt',
          'userId',
        ],
        indexes: [{ name: 'StaffMember_status_idx_e98638ab', columns: ['status'] }],
        summary:
          'Recreates table StaffMember to apply schema changes: database/StaffMember/column:passwordHash; database/StaffMember/column:totpPendingEncrypted; database/StaffMember/column:totpSecretEncrypted',
        postchecks: [
          {
            description: 'verify "passwordHash" nullability on "StaffMember"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('StaffMember') WHERE name = 'passwordHash' AND "notnull" = 1`,
          },
          {
            description: 'verify "totpPendingEncrypted" nullability on "StaffMember"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('StaffMember') WHERE name = 'totpPendingEncrypted' AND "notnull" = 0`,
          },
          {
            description: 'verify "totpSecretEncrypted" nullability on "StaffMember"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('StaffMember') WHERE name = 'totpSecretEncrypted' AND "notnull" = 0`,
          },
        ],
        operationClass: 'additive',
        temporaryValues: { passwordHash: sql`''` },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
