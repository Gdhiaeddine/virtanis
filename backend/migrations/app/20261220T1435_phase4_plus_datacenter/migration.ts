#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/b2f522962b7e855f0539067535b1f864ea8a7f78190af617626abfb484e38a9e/contract';
import endContract from '../../snapshots/b2f522962b7e855f0539067535b1f864ea8a7f78190af617626abfb484e38a9e/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/c8cce042f23ebfbdda293da2df6f33fea160ba5d9961f89abc2ce312d3a916c3/contract';
import startContract from '../../snapshots/c8cce042f23ebfbdda293da2df6f33fea160ba5d9961f89abc2ce312d3a916c3/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
  unique,
} from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        table: 'BackupRestoreRequest',
        columns: [
          col('actorId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('actorType', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('backupRef', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('completedAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime-temporal@1' } }),
          col('createdAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('databaseName', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('errorCode', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('errorMessage', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('internalServiceId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('providerAccountRef', 'TEXT', {
            notNull: true,
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('providerId', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('providerResponse', 'TEXT', { codecRef: { codecId: 'sqlite/json@1' } }),
          col('scope', 'TEXT', {
            notNull: true,
            default: lit('full'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('status', 'TEXT', {
            notNull: true,
            default: lit('pending'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        table: 'ProviderOperation',
        columns: [
          col('actorId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('actorType', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('attempts', 'INTEGER', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('completedAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime-temporal@1' } }),
          col('createdAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('durationMs', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('errorCode', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('errorMessage', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('idempotencyKey', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('internalServiceId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('operation', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('providerAccountRef', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('providerId', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('providerKind', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('requestSummary', 'TEXT', { codecRef: { codecId: 'sqlite/json@1' } }),
          col('responseSummary', 'TEXT', { codecRef: { codecId: 'sqlite/json@1' } }),
          col('startedAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('status', 'TEXT', {
            notNull: true,
            default: lit('pending'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [primaryKey(['id']), unique(['idempotencyKey'])],
      }),
      this.createTable({
        table: 'ProviderSsoTicket',
        columns: [
          col('accountRef', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('createdAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('expiresAt', 'TEXT', {
            notNull: true,
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('hostingServiceId', 'TEXT', {
            notNull: true,
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('providerId', 'INTEGER', {
            notNull: true,
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('target', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('tokenHash', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('usedAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime-temporal@1' } }),
          col('userId', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
        ],
        constraints: [primaryKey(['id']), unique(['tokenHash'])],
      }),
      this.addColumn({
        table: 'HostingProvider',
        column: {
          name: 'capabilities',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/json@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'HostingProvider',
        column: {
          name: 'defaultPackage',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'HostingProvider',
        column: {
          name: 'defaultServer',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'HostingProvider',
        column: {
          name: 'maintenanceMode',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: false },
          codecRef: { codecId: 'sqlite/boolean@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'HostingProvider',
        column: {
          name: 'providerKind',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'ServiceUsage',
        column: {
          name: 'available',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: true },
          codecRef: { codecId: 'sqlite/boolean@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'ServiceUsage',
        column: {
          name: 'source',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'ServiceUsage',
        column: {
          name: 'unavailableReason',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
      this.createIndex({
        table: 'BackupRestoreRequest',
        index: 'BackupRestoreRequest_internalServiceId_idx_f8e35249',
        columns: ['internalServiceId'],
      }),
      this.createIndex({
        table: 'BackupRestoreRequest',
        index: 'BackupRestoreRequest_providerAccountRef_idx_91cca2d7',
        columns: ['providerAccountRef'],
      }),
      this.createIndex({
        table: 'BackupRestoreRequest',
        index: 'BackupRestoreRequest_providerId_idx_d1904c54',
        columns: ['providerId'],
      }),
      this.createIndex({
        table: 'BackupRestoreRequest',
        index: 'BackupRestoreRequest_status_idx_e98638ab',
        columns: ['status'],
      }),
      this.createIndex({
        table: 'ProviderOperation',
        index: 'ProviderOperation_createdAt_idx_9575dbd7',
        columns: ['createdAt'],
      }),
      this.createIndex({
        table: 'ProviderOperation',
        index: 'ProviderOperation_internalServiceId_idx_f8e35249',
        columns: ['internalServiceId'],
      }),
      this.createIndex({
        table: 'ProviderOperation',
        index: 'ProviderOperation_operation_idx_26a9bad4',
        columns: ['operation'],
      }),
      this.createIndex({
        table: 'ProviderOperation',
        index: 'ProviderOperation_providerId_idx_d1904c54',
        columns: ['providerId'],
      }),
      this.createIndex({
        table: 'ProviderOperation',
        index: 'ProviderOperation_status_idx_e98638ab',
        columns: ['status'],
      }),
      this.createIndex({
        table: 'ProviderSsoTicket',
        index: 'ProviderSsoTicket_expiresAt_idx_6b6b8c10',
        columns: ['expiresAt'],
      }),
      this.createIndex({
        table: 'ProviderSsoTicket',
        index: 'ProviderSsoTicket_hostingServiceId_idx_0b39e10c',
        columns: ['hostingServiceId'],
      }),
      this.createIndex({
        table: 'ProviderSsoTicket',
        index: 'ProviderSsoTicket_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.recreateTable({
        tableName: 'HostingService',
        contractTable: {
          columns: [
            {
              name: 'config',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/json@1' },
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
              name: 'id',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'internalServiceId',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'metadata',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/json@1' },
              nullable: true,
            },
            {
              name: 'name',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'providerId',
              typeSql: 'INTEGER',
              codecRef: { codecId: 'sqlite/integer@1' },
              nullable: true,
            },
            {
              name: 'providerRef',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'serviceType',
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
              name: 'subscriptionId',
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
          uniques: [{ columns: ['internalServiceId'] }, { columns: ['providerId', 'providerRef'] }],
          foreignKeys: [
            {
              columns: ['providerId'],
              references: { table: 'HostingProvider', columns: ['id'] },
              onDelete: 'setNull',
            },
            {
              columns: ['subscriptionId'],
              references: { table: 'Subscription', columns: ['id'] },
              onDelete: 'cascade',
            },
          ],
        },
        schemaColumnNames: [
          'config',
          'createdAt',
          'deletedAt',
          'deletedBy',
          'id',
          'metadata',
          'name',
          'providerId',
          'providerRef',
          'serviceType',
          'status',
          'subscriptionId',
          'updatedAt',
        ],
        indexes: [
          { name: 'HostingService_providerId_idx_d1904c54', columns: ['providerId'] },
          { name: 'HostingService_providerRef_idx_592d5969', columns: ['providerRef'] },
          { name: 'HostingService_serviceType_idx_fedda292', columns: ['serviceType'] },
          { name: 'HostingService_status_idx_e98638ab', columns: ['status'] },
          {
            name: 'HostingService_subscriptionId_idx_edbe96bf',
            columns: ['subscriptionId'],
          },
        ],
        summary:
          'Recreates table HostingService to apply schema changes: database/HostingService/unique:internalServiceId; database/HostingService/column:internalServiceId',
        postchecks: [
          {
            description: 'verify "internalServiceId" nullability on "HostingService"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('HostingService') WHERE name = 'internalServiceId' AND "notnull" = 0`,
          },
          {
            description: 'verify unique constraint (internalServiceId) on "HostingService"',
            sql: `SELECT EXISTS (SELECT 1 FROM pragma_index_list('HostingService') l WHERE l."unique" = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name)) = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('internalServiceId')) = 1)`,
          },
          {
            description: 'verify unique constraint (providerId, providerRef) on "HostingService"',
            sql: `SELECT EXISTS (SELECT 1 FROM pragma_index_list('HostingService') l WHERE l."unique" = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name)) = 2 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('providerId', 'providerRef')) = 2)`,
          },
          {
            description:
              'verify "HostingService" has no unique constraint besides the expected ones',
            sql: "SELECT NOT EXISTS (SELECT 1 FROM pragma_index_list('HostingService') l WHERE l.origin = 'u' AND NOT (((SELECT COUNT(*) FROM pragma_index_info(l.name)) = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('internalServiceId')) = 1) OR ((SELECT COUNT(*) FROM pragma_index_info(l.name)) = 2 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('providerId', 'providerRef')) = 2)))",
          },
        ],
        operationClass: 'widening',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
