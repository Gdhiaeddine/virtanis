#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/81ed7979ad421a10d2808c36f3e7b3f7cae4d819ed270078391918b9611c0a8b/contract';
import startContract from '../../snapshots/81ed7979ad421a10d2808c36f3e7b3f7cae4d819ed270078391918b9611c0a8b/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/c8cce042f23ebfbdda293da2df6f33fea160ba5d9961f89abc2ce312d3a916c3/contract';
import endContract from '../../snapshots/c8cce042f23ebfbdda293da2df6f33fea160ba5d9961f89abc2ce312d3a916c3/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.recreateTable({
        tableName: 'AuditLogEntry',
        contractTable: {
          columns: [
            {
              name: 'action',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'createdAt',
              typeSql: 'TEXT',
              default: { kind: 'function', expression: sql`now()` },
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: false,
            },
            {
              name: 'details',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/json@1' },
              nullable: true,
            },
            {
              name: 'hash',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'id',
              typeSql: 'INTEGER',
              nullable: false,
              inlineAutoincrementPrimaryKey: true,
            },
            {
              name: 'ipAddress',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'prevHash',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'resource',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'result',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'staffId',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: true,
            },
            {
              name: 'staffName',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'timestamp',
              typeSql: 'TEXT',
              default: { kind: 'function', expression: sql`now()` },
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: false,
            },
          ],
          primaryKey: { columns: ['id'] },
          uniques: [],
          foreignKeys: [
            {
              columns: ['staffId'],
              references: { table: 'StaffMember', columns: ['id'] },
              onDelete: 'setNull',
            },
          ],
        },
        schemaColumnNames: [
          'action',
          'createdAt',
          'details',
          'hash',
          'id',
          'ipAddress',
          'prevHash',
          'resource',
          'result',
          'staffId',
          'staffName',
          'timestamp',
        ],
        indexes: [
          { name: 'AuditLogEntry_action_idx_cd0d2116', columns: ['action'] },
          { name: 'AuditLogEntry_staffId_idx_ce92c64e', columns: ['staffId'] },
          { name: 'AuditLogEntry_staffName_idx_a0880cee', columns: ['staffName'] },
          { name: 'AuditLogEntry_timestamp_idx_a2429bb8', columns: ['timestamp'] },
        ],
        summary:
          'Recreates table AuditLogEntry to apply schema changes: database/AuditLogEntry/column:hash',
        postchecks: [
          {
            description: 'verify "hash" nullability on "AuditLogEntry"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('AuditLogEntry') WHERE name = 'hash' AND "notnull" = 0`,
          },
        ],
        operationClass: 'widening',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
