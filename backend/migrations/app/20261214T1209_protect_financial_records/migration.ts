#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/302bf1917047b92d95fe80503fb0b19249dc1f7329b60fa70c17a408238aacab/contract';
import startContract from '../../snapshots/302bf1917047b92d95fe80503fb0b19249dc1f7329b60fa70c17a408238aacab/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/423c419093311e394b103069c23cc56392abb751718a673e4befe7fedcf787d8/contract';
import endContract from '../../snapshots/423c419093311e394b103069c23cc56392abb751718a673e4befe7fedcf787d8/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        table: 'AdminInvoice',
        column: {
          name: 'protected',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: true },
          codecRef: { codecId: 'sqlite/boolean@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'AdminTransaction',
        column: {
          name: 'protected',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: true },
          codecRef: { codecId: 'sqlite/boolean@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'Invoice',
        column: {
          name: 'protected',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: true },
          codecRef: { codecId: 'sqlite/boolean@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'InvoiceItem',
        column: {
          name: 'protected',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: true },
          codecRef: { codecId: 'sqlite/boolean@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'Payment',
        column: {
          name: 'protected',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: true },
          codecRef: { codecId: 'sqlite/boolean@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'PaymentAttempt',
        column: {
          name: 'protected',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: true },
          codecRef: { codecId: 'sqlite/boolean@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'PaymentVerification',
        column: {
          name: 'protected',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: true },
          codecRef: { codecId: 'sqlite/boolean@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'PaymentVerificationItem',
        column: {
          name: 'protected',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: true },
          codecRef: { codecId: 'sqlite/boolean@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'RefundRequest',
        column: {
          name: 'protected',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: true },
          codecRef: { codecId: 'sqlite/boolean@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'Transaction',
        column: {
          name: 'protected',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: true },
          codecRef: { codecId: 'sqlite/boolean@1' },
          nullable: false,
        },
      }),
      this.recreateTable({
        tableName: 'CreditNote',
        contractTable: {
          columns: [
            {
              name: 'amountDzd',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/decimal@1' },
              nullable: false,
            },
            {
              name: 'appliedAt',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: true,
            },
            {
              name: 'appliedToInvoiceId',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: true,
            },
            {
              name: 'createdAt',
              typeSql: 'TEXT',
              default: { kind: 'function', expression: sql`now()` },
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: false,
            },
            {
              name: 'creditNoteNumber',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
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
              name: 'id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'invoiceId',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: false,
            },
            {
              name: 'issuedAt',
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
              name: 'status',
              typeSql: 'TEXT',
              default: { kind: 'literal', value: 'Draft' },
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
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
              nullable: false,
            },
            {
              name: 'uuid',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
          ],
          primaryKey: { columns: ['id'] },
          uniques: [{ columns: ['creditNoteNumber'] }, { columns: ['uuid'] }],
          foreignKeys: [
            {
              columns: ['invoiceId'],
              references: { table: 'Invoice', columns: ['id'] },
              onDelete: 'restrict',
            },
          ],
        },
        schemaColumnNames: [
          'amountDzd',
          'appliedAt',
          'appliedToInvoiceId',
          'createdAt',
          'creditNoteNumber',
          'currency',
          'id',
          'invoiceId',
          'issuedAt',
          'reason',
          'status',
          'updatedAt',
          'userId',
          'uuid',
        ],
        indexes: [
          { name: 'CreditNote_invoiceId_idx_d5c4f70e', columns: ['invoiceId'] },
          { name: 'CreditNote_status_idx_e98638ab', columns: ['status'] },
          { name: 'CreditNote_userId_idx_a489d58a', columns: ['userId'] },
        ],
        summary:
          'Recreates table CreditNote to apply schema changes: database/CreditNote/foreign-key:invoiceId->.Invoice(id); database/CreditNote/column:protected',
        postchecks: [
          {
            description: 'verify "protected" nullability on "CreditNote"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('CreditNote') WHERE name = 'protected' AND "notnull" = 1`,
          },
          {
            description: 'verify foreign key (invoiceId) → Invoice(id) on "CreditNote"',
            sql: `SELECT EXISTS (SELECT 1 FROM pragma_foreign_key_list('CreditNote') f WHERE f."table" = 'Invoice' AND f.on_delete = 'RESTRICT' AND f.on_update = 'NO ACTION' GROUP BY f.id HAVING COUNT(*) = 1 AND SUM(CASE WHEN (f."from", f."to") IN (('invoiceId', 'id')) THEN 1 ELSE 0 END) = 1)`,
          },
          {
            description: 'verify "CreditNote" has exactly 1 foreign keys',
            sql: "SELECT (SELECT COUNT(DISTINCT id) FROM pragma_foreign_key_list('CreditNote')) = 1",
          },
        ],
        operationClass: 'widening',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
