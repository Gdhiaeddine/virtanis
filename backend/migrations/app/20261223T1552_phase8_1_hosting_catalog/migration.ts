#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/6cb4fb0c19f4337100d79ce750b2a61e129dee9fc2451cf587f393858c705869/contract';
import endContract from '../../snapshots/6cb4fb0c19f4337100d79ce750b2a61e129dee9fc2451cf587f393858c705869/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/b2f522962b7e855f0539067535b1f864ea8a7f78190af617626abfb484e38a9e/contract';
import startContract from '../../snapshots/b2f522962b7e855f0539067535b1f864ea8a7f78190af617626abfb484e38a9e/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.recreateTable({
        tableName: 'HostingPackage',
        contractTable: {
          columns: [
            {
              name: 'backupIncluded',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: true },
              codecRef: { codecId: 'sqlite/boolean@1' },
              nullable: false,
            },
            {
              name: 'bandwidthLimitGb',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: false,
            },
            {
              name: 'controlPanel',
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
              name: 'databasesLimit',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: false,
            },
            {
              name: 'diskLimitGb',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: false,
            },
            {
              name: 'ftpAccountsLimit',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: false,
            },
            {
              name: 'id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'inodesLimit',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: '0' },
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: false,
            },
            {
              name: 'mailboxesLimit',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: false,
            },
            {
              name: 'nodeVersions',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/json@1' },
              nullable: true,
            },
            {
              name: 'nodejsIncluded',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: false },
              codecRef: { codecId: 'sqlite/boolean@1' },
              nullable: false,
            },
            {
              name: 'phpVersions',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/json@1' },
              nullable: false,
            },
            {
              name: 'productId',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'redisIncluded',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: true },
              codecRef: { codecId: 'sqlite/boolean@1' },
              nullable: false,
            },
            {
              name: 'sslIncluded',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: true },
              codecRef: { codecId: 'sqlite/boolean@1' },
              nullable: false,
            },
            {
              name: 'subdomainsLimit',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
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
          uniques: [],
          foreignKeys: [
            {
              columns: ['productId'],
              references: { table: 'Product', columns: ['id'] },
              onDelete: 'cascade',
            },
          ],
        },
        schemaColumnNames: [
          'backupIncluded',
          'bandwidthLimitGb',
          'controlPanel',
          'createdAt',
          'databasesLimit',
          'diskLimitGb',
          'ftpAccountsLimit',
          'id',
          'mailboxesLimit',
          'nodeVersions',
          'phpVersions',
          'productId',
          'sslIncluded',
          'subdomainsLimit',
          'updatedAt',
        ],
        indexes: [{ name: 'HostingPackage_productId_idx_5858600a', columns: ['productId'] }],
        summary:
          'Recreates table HostingPackage to apply schema changes: database/HostingPackage/column:backupIncluded/default; database/HostingPackage/column:inodesLimit; database/HostingPackage/column:nodejsIncluded; database/HostingPackage/column:redisIncluded',
        postchecks: [
          {
            description: 'verify "backupIncluded" default on "HostingPackage"',
            columnDefault: 'backupIncluded',
          },
          {
            description: 'verify "inodesLimit" nullability on "HostingPackage"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('HostingPackage') WHERE name = 'inodesLimit' AND "notnull" = 1`,
          },
          {
            description: 'verify "nodejsIncluded" nullability on "HostingPackage"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('HostingPackage') WHERE name = 'nodejsIncluded' AND "notnull" = 1`,
          },
          {
            description: 'verify "redisIncluded" nullability on "HostingPackage"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('HostingPackage') WHERE name = 'redisIncluded' AND "notnull" = 1`,
          },
        ],
        operationClass: 'widening',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
