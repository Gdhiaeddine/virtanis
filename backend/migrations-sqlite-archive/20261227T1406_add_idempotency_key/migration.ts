#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/ad6c5ef69f8e3ce70b753f0b19787b365b620b0318e1940c3219a1b63ddfdf68/contract';
import endContract from '../../snapshots/ad6c5ef69f8e3ce70b753f0b19787b365b620b0318e1940c3219a1b63ddfdf68/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/f344a7a3f32fbb26f1a613ddf6d24e6b24c18024b9a1466d9345470d95113b48/contract';
import startContract from '../../snapshots/f344a7a3f32fbb26f1a613ddf6d24e6b24c18024b9a1466d9345470d95113b48/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.recreateTable({
        tableName: 'ProvisioningJob',
        contractTable: {
          columns: [
            {
              name: 'amountDzd',
              typeSql: 'TEXT',
              default: { kind: 'literal', value: '0' },
              codecRef: { codecId: 'sqlite/decimal@1' },
              nullable: false,
            },
            {
              name: 'attempts',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: '0' },
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: false,
            },
            {
              name: 'category',
              typeSql: 'TEXT',
              default: { kind: 'literal', value: 'web' },
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'completedAt',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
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
              name: 'currentStep',
              typeSql: 'TEXT',
              default: { kind: 'literal', value: 'pending' },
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
              name: 'dispatchCount',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: '0' },
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: false,
            },
            {
              name: 'domainName',
              typeSql: 'TEXT',
              default: { kind: 'literal', value: '' },
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'email',
              typeSql: 'TEXT',
              default: { kind: 'literal', value: '' },
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'errorMessage',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'externalId',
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
              name: 'idempotencyKey',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'lastDispatchAt',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: true,
            },
            {
              name: 'operation',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'orderId',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'paymentMethod',
              typeSql: 'TEXT',
              default: { kind: 'literal', value: 'chargily' },
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'planId',
              typeSql: 'TEXT',
              default: { kind: 'literal', value: '' },
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'planName',
              typeSql: 'TEXT',
              default: { kind: 'literal', value: '' },
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'providerData',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/json@1' },
              nullable: true,
            },
            {
              name: 'providerId',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: true,
            },
            {
              name: 'providerName',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'providerRef',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'providerResponse',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'serviceName',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'status',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'updatedAt',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/datetime@1' },
              nullable: false,
            },
          ],
          primaryKey: { columns: ['id'] },
          uniques: [{ columns: ['externalId'] }, { columns: ['idempotencyKey'] }],
          foreignKeys: [],
        },
        schemaColumnNames: [
          'amountDzd',
          'attempts',
          'category',
          'completedAt',
          'createdAt',
          'currentStep',
          'customerName',
          'dispatchCount',
          'domainName',
          'email',
          'errorMessage',
          'externalId',
          'id',
          'lastDispatchAt',
          'operation',
          'orderId',
          'paymentMethod',
          'planId',
          'planName',
          'providerData',
          'providerId',
          'providerName',
          'providerRef',
          'providerResponse',
          'serviceName',
          'status',
          'updatedAt',
        ],
        indexes: [
          { name: 'ProvisioningJob_orderId_idx_d284871b', columns: ['orderId'] },
          { name: 'ProvisioningJob_status_idx_e98638ab', columns: ['status'] },
          {
            name: 'ProvisioningJob_status_updatedAt_idx_29f913bb',
            columns: ['status', 'updatedAt'],
          },
        ],
        summary:
          'Recreates table ProvisioningJob to apply schema changes: database/ProvisioningJob/unique:idempotencyKey; database/ProvisioningJob/column:idempotencyKey',
        postchecks: [
          {
            description: 'verify "idempotencyKey" nullability on "ProvisioningJob"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('ProvisioningJob') WHERE name = 'idempotencyKey' AND "notnull" = 0`,
          },
          {
            description: 'verify unique constraint (externalId) on "ProvisioningJob"',
            sql: `SELECT EXISTS (SELECT 1 FROM pragma_index_list('ProvisioningJob') l WHERE l."unique" = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name)) = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('externalId')) = 1)`,
          },
          {
            description: 'verify unique constraint (idempotencyKey) on "ProvisioningJob"',
            sql: `SELECT EXISTS (SELECT 1 FROM pragma_index_list('ProvisioningJob') l WHERE l."unique" = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name)) = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('idempotencyKey')) = 1)`,
          },
          {
            description:
              'verify "ProvisioningJob" has no unique constraint besides the expected ones',
            sql: "SELECT NOT EXISTS (SELECT 1 FROM pragma_index_list('ProvisioningJob') l WHERE l.origin = 'u' AND NOT (((SELECT COUNT(*) FROM pragma_index_info(l.name)) = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('externalId')) = 1) OR ((SELECT COUNT(*) FROM pragma_index_info(l.name)) = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('idempotencyKey')) = 1)))",
          },
        ],
        operationClass: 'widening',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
