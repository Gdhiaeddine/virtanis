#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/1793a93e119e557081e229e3bc3b39c3ec6811c9b61ba4315b766464a5550ee6/contract';
import endContract from '../../snapshots/1793a93e119e557081e229e3bc3b39c3ec6811c9b61ba4315b766464a5550ee6/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/423c419093311e394b103069c23cc56392abb751718a673e4befe7fedcf787d8/contract';
import startContract from '../../snapshots/423c419093311e394b103069c23cc56392abb751718a673e4befe7fedcf787d8/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.recreateTable({
        tableName: 'RefundRequest',
        contractTable: {
          columns: [
            {
              name: 'amountDzd',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/decimal@1' },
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
              name: 'currency',
              typeSql: 'TEXT',
              default: { kind: 'literal', value: 'DZD' },
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'customerName',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'evidence',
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
              name: 'processedAt',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: true,
            },
            {
              name: 'protected',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: true },
              codecRef: { codecId: 'sqlite/boolean@1' },
              nullable: false,
            },
            {
              name: 'reason',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'requestDate',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: false,
            },
            {
              name: 'status',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'transactionId',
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
            {
              name: 'uuid',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
          ],
          primaryKey: { columns: ['id'] },
          uniques: [{ columns: ['uuid'] }],
          foreignKeys: [
            {
              columns: ['transactionId'],
              references: { table: 'Transaction', columns: ['id'] },
              onDelete: 'setNull',
            },
          ],
        },
        schemaColumnNames: [
          'amountDzd',
          'createdAt',
          'currency',
          'customerName',
          'evidence',
          'id',
          'processedAt',
          'protected',
          'reason',
          'requestDate',
          'status',
          'transactionId',
          'updatedAt',
          'userId',
          'uuid',
        ],
        indexes: [
          { name: 'RefundRequest_status_idx_e98638ab', columns: ['status'] },
          { name: 'RefundRequest_transactionId_idx_d3180832', columns: ['transactionId'] },
          { name: 'RefundRequest_userId_idx_a489d58a', columns: ['userId'] },
        ],
        summary:
          'Recreates table RefundRequest to apply schema changes: database/RefundRequest/column:userId',
        postchecks: [
          {
            description: 'verify "userId" nullability on "RefundRequest"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('RefundRequest') WHERE name = 'userId' AND "notnull" = 0`,
          },
        ],
        operationClass: 'widening',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
