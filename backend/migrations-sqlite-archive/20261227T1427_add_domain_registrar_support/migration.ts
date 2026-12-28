#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/927d62d160487b4bc5ea126086c29d3c83a79e6554b123902f172427b56902e9/contract';
import endContract from '../../snapshots/927d62d160487b4bc5ea126086c29d3c83a79e6554b123902f172427b56902e9/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/ad6c5ef69f8e3ce70b753f0b19787b365b620b0318e1940c3219a1b63ddfdf68/contract';
import startContract from '../../snapshots/ad6c5ef69f8e3ce70b753f0b19787b365b620b0318e1940c3219a1b63ddfdf68/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  foreignKey,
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
        table: 'DnsRecordHistory',
        columns: [
          col('action', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('changedAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('changedBy', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('domainId', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('newPriority', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('newTtl', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('newValue', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('oldPriority', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('oldTtl', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('oldValue', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('recordId', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('type', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('userId', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
        ],
        constraints: [foreignKey(['domainId'], 'Domain', ['id'], { onDelete: 'cascade' })],
      }),
      this.createTable({
        table: 'DomainExpirationNotice',
        columns: [
          col('acknowledgedAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime-temporal@1' } }),
          col('domainId', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
          col('emailSent', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('noticeType', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('sentAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          foreignKey(['domainId'], 'Domain', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'Registrar',
        columns: [
          col('activeServices', 'INTEGER', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('apiStatus', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('authMethod', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('capabilities', 'TEXT', { codecRef: { codecId: 'sqlite/json@1' } }),
          col('connectionStatus', 'TEXT', {
            notNull: true,
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('createdAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('defaultPackage', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('defaultServer', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('documentsRequired', 'TEXT', { codecRef: { codecId: 'sqlite/json@1' } }),
          col('endpoint', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('externalId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('isDzManual', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('lastSync', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('location', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('maintenanceMode', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('maskedSecret', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('providerKind', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('type', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('website', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [unique(['externalId'])],
      }),
      this.createIndex({
        table: 'DnsRecordHistory',
        index: 'DnsRecordHistory_changedAt_idx_627a12db',
        columns: ['changedAt'],
      }),
      this.createIndex({
        table: 'DnsRecordHistory',
        index: 'DnsRecordHistory_domainId_idx_20643a34',
        columns: ['domainId'],
      }),
      this.createIndex({
        table: 'DnsRecordHistory',
        index: 'DnsRecordHistory_recordId_idx_6f7ec67b',
        columns: ['recordId'],
      }),
      this.createIndex({
        table: 'DnsRecordHistory',
        index: 'DnsRecordHistory_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        table: 'DomainExpirationNotice',
        index: 'DomainExpirationNotice_domainId_idx_20643a34',
        columns: ['domainId'],
      }),
      this.createIndex({
        table: 'DomainExpirationNotice',
        index: 'DomainExpirationNotice_noticeType_idx_52976845',
        columns: ['noticeType'],
      }),
      this.createIndex({
        table: 'DomainExpirationNotice',
        index: 'DomainExpirationNotice_sentAt_idx_143b1b4c',
        columns: ['sentAt'],
      }),
      this.createIndex({
        table: 'Registrar',
        index: 'Registrar_connectionStatus_idx_776a4b6e',
        columns: ['connectionStatus'],
      }),
      this.createIndex({
        table: 'Registrar',
        index: 'Registrar_isDzManual_idx_6062b80a',
        columns: ['isDzManual'],
      }),
      this.createIndex({
        table: 'Registrar',
        index: 'Registrar_type_idx_b6b604ea',
        columns: ['type'],
      }),
      this.recreateTable({
        tableName: 'Domain',
        contractTable: {
          columns: [
            {
              name: 'autoRenew',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: true },
              codecRef: { codecId: 'sqlite/boolean@1' },
              nullable: false,
            },
            {
              name: 'cancellationReason',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'cancelledAt',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: true,
            },
            {
              name: 'contacts',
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
              name: 'currency',
              typeSql: 'TEXT',
              default: { kind: 'literal', value: 'DZD' },
              codecRef: { codecId: 'sqlite/text@1' },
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
              name: 'documentsRequired',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/json@1' },
              nullable: true,
            },
            {
              name: 'documentsSubmitted',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: false },
              codecRef: { codecId: 'sqlite/boolean@1' },
              nullable: false,
            },
            {
              name: 'expiresAt',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: false,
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
              name: 'isDemo',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: false },
              codecRef: { codecId: 'sqlite/boolean@1' },
              nullable: false,
            },
            {
              name: 'manualProcessing',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: false },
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
              name: 'nameservers',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/json@1' },
              nullable: false,
            },
            {
              name: 'registeredAt',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: false,
            },
            {
              name: 'registrar',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'registrarDomainId',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'registrarResponse',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/json@1' },
              nullable: true,
            },
            {
              name: 'renewalPriceDzd',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/decimal@1' },
              nullable: false,
            },
            {
              name: 'status',
              typeSql: 'TEXT',
              default: { kind: 'literal', value: 'Pending' },
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'tld',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: false,
            },
            {
              name: 'transferAuthCode',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/text@1' },
              nullable: true,
            },
            {
              name: 'transferLock',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: true },
              codecRef: { codecId: 'sqlite/boolean@1' },
              nullable: false,
            },
            {
              name: 'transferRequestedAt',
              typeSql: 'TEXT',
              codecRef: { codecId: 'sqlite/datetime-temporal@1' },
              nullable: true,
            },
            {
              name: 'transferStatus',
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
              nullable: false,
            },
            {
              name: 'usingVirtanisNs',
              typeSql: 'INTEGER',
              default: { kind: 'literal', value: true },
              codecRef: { codecId: 'sqlite/boolean@1' },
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
          uniques: [
            { columns: ['idempotencyKey'] },
            { columns: ['name', 'tld'] },
            { columns: ['uuid'] },
          ],
          foreignKeys: [
            {
              columns: ['userId'],
              references: { table: 'User', columns: ['id'] },
              onDelete: 'cascade',
            },
          ],
        },
        schemaColumnNames: [
          'autoRenew',
          'contacts',
          'createdAt',
          'currency',
          'deletedAt',
          'deletedBy',
          'expiresAt',
          'id',
          'isDemo',
          'name',
          'nameservers',
          'registeredAt',
          'registrar',
          'renewalPriceDzd',
          'status',
          'tld',
          'transferLock',
          'updatedAt',
          'userId',
          'usingVirtanisNs',
          'uuid',
        ],
        indexes: [
          { name: 'Domain_expiresAt_idx_6b6b8c10', columns: ['expiresAt'] },
          {
            name: 'Domain_status_expiresAt_idx_c206f415',
            columns: ['status', 'expiresAt'],
          },
          { name: 'Domain_status_idx_e98638ab', columns: ['status'] },
          { name: 'Domain_userId_idx_a489d58a', columns: ['userId'] },
          {
            name: 'Domain_userId_status_expiresAt_idx_10ff801b',
            columns: ['userId', 'status', 'expiresAt'],
          },
          { name: 'Domain_userId_status_idx_e4a128ba', columns: ['userId', 'status'] },
        ],
        summary:
          'Recreates table Domain to apply schema changes: database/Domain/unique:idempotencyKey; database/Domain/column:cancellationReason; database/Domain/column:cancelledAt; database/Domain/column:documentsRequired; database/Domain/column:documentsSubmitted; database/Domain/column:idempotencyKey; database/Domain/column:manualProcessing; database/Domain/column:registrarDomainId; database/Domain/column:registrarResponse; database/Domain/column:transferAuthCode; database/Domain/column:transferRequestedAt; database/Domain/column:transferStatus',
        postchecks: [
          {
            description: 'verify "cancellationReason" nullability on "Domain"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Domain') WHERE name = 'cancellationReason' AND "notnull" = 0`,
          },
          {
            description: 'verify "cancelledAt" nullability on "Domain"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Domain') WHERE name = 'cancelledAt' AND "notnull" = 0`,
          },
          {
            description: 'verify "documentsRequired" nullability on "Domain"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Domain') WHERE name = 'documentsRequired' AND "notnull" = 0`,
          },
          {
            description: 'verify "documentsSubmitted" nullability on "Domain"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Domain') WHERE name = 'documentsSubmitted' AND "notnull" = 1`,
          },
          {
            description: 'verify "idempotencyKey" nullability on "Domain"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Domain') WHERE name = 'idempotencyKey' AND "notnull" = 0`,
          },
          {
            description: 'verify "manualProcessing" nullability on "Domain"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Domain') WHERE name = 'manualProcessing' AND "notnull" = 1`,
          },
          {
            description: 'verify "registrarDomainId" nullability on "Domain"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Domain') WHERE name = 'registrarDomainId' AND "notnull" = 0`,
          },
          {
            description: 'verify "registrarResponse" nullability on "Domain"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Domain') WHERE name = 'registrarResponse' AND "notnull" = 0`,
          },
          {
            description: 'verify "transferAuthCode" nullability on "Domain"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Domain') WHERE name = 'transferAuthCode' AND "notnull" = 0`,
          },
          {
            description: 'verify "transferRequestedAt" nullability on "Domain"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Domain') WHERE name = 'transferRequestedAt' AND "notnull" = 0`,
          },
          {
            description: 'verify "transferStatus" nullability on "Domain"',
            sql: `SELECT COUNT(*) > 0 FROM pragma_table_info('Domain') WHERE name = 'transferStatus' AND "notnull" = 0`,
          },
          {
            description: 'verify unique constraint (idempotencyKey) on "Domain"',
            sql: `SELECT EXISTS (SELECT 1 FROM pragma_index_list('Domain') l WHERE l."unique" = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name)) = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('idempotencyKey')) = 1)`,
          },
          {
            description: 'verify unique constraint (name, tld) on "Domain"',
            sql: `SELECT EXISTS (SELECT 1 FROM pragma_index_list('Domain') l WHERE l."unique" = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name)) = 2 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('name', 'tld')) = 2)`,
          },
          {
            description: 'verify unique constraint (uuid) on "Domain"',
            sql: `SELECT EXISTS (SELECT 1 FROM pragma_index_list('Domain') l WHERE l."unique" = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name)) = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('uuid')) = 1)`,
          },
          {
            description: 'verify "Domain" has no unique constraint besides the expected ones',
            sql: "SELECT NOT EXISTS (SELECT 1 FROM pragma_index_list('Domain') l WHERE l.origin = 'u' AND NOT (((SELECT COUNT(*) FROM pragma_index_info(l.name)) = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('idempotencyKey')) = 1) OR ((SELECT COUNT(*) FROM pragma_index_info(l.name)) = 2 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('name', 'tld')) = 2) OR ((SELECT COUNT(*) FROM pragma_index_info(l.name)) = 1 AND (SELECT COUNT(*) FROM pragma_index_info(l.name) WHERE name IN ('uuid')) = 1)))",
          },
        ],
        operationClass: 'widening',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
