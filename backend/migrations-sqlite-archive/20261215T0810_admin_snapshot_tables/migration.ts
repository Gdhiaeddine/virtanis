#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/1793a93e119e557081e229e3bc3b39c3ec6811c9b61ba4315b766464a5550ee6/contract';
import startContract from '../../snapshots/1793a93e119e557081e229e3bc3b39c3ec6811c9b61ba4315b766464a5550ee6/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/e6db1be83a0c23f78abebdbbb358783111a493eff33734b689863b5506fabfff/contract';
import endContract from '../../snapshots/e6db1be83a0c23f78abebdbbb358783111a493eff33734b689863b5506fabfff/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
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
        table: 'AdminBackup',
        columns: [
          col('backupDate', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('backupType', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('createdAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('customerId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('customerName', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('provider', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('retentionDate', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('serviceName', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('sizeGb', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('status', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
      }),
      this.createTable({
        table: 'AdminEmailService',
        columns: [
          col('abuseWarning', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('createdAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('customerId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('customerName', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('domain', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('mailboxCount', 'INTEGER', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('provider', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('status', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('storageLimitGb', 'REAL', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'sqlite/real@1' },
          }),
          col('storageUsedGb', 'REAL', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'sqlite/real@1' },
          }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
      }),
      this.createTable({
        table: 'AdminSetting',
        columns: [
          col('backupRetentionDays', 'INTEGER', {
            notNull: true,
            default: lit('30'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('backupSchedule', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('businessAddress', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('companyName', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('createdAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('currency', 'TEXT', {
            notNull: true,
            default: lit('DZD'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('dateFormat', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('defaultLanguage', 'TEXT', {
            notNull: true,
            default: lit('EN'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('gracePeriodDays', 'INTEGER', {
            notNull: true,
            default: lit('7'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('id', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
          col('invoicePrefix', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('maintenanceMessage', 'TEXT', {
            notNull: true,
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('maintenanceMode', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('requireAdminMfa', 'INTEGER', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('sessionTimeoutHours', 'INTEGER', {
            notNull: true,
            default: lit('12'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('supportEmail', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('timeZone', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('websiteUrl', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        table: 'AdminSslCertificate',
        columns: [
          col('certType', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('createdAt', 'TEXT', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          }),
          col('customerId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('customerName', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('domain', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('expirationDate', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('issueDate', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('provider', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('status', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
      }),
      this.createIndex({
        table: 'AdminBackup',
        index: 'AdminBackup_customerId_idx_b2a8a46c',
        columns: ['customerId'],
      }),
      this.createIndex({
        table: 'AdminBackup',
        index: 'AdminBackup_status_idx_e98638ab',
        columns: ['status'],
      }),
      this.createIndex({
        table: 'AdminEmailService',
        index: 'AdminEmailService_customerId_idx_b2a8a46c',
        columns: ['customerId'],
      }),
      this.createIndex({
        table: 'AdminEmailService',
        index: 'AdminEmailService_status_idx_e98638ab',
        columns: ['status'],
      }),
      this.createIndex({
        table: 'AdminSslCertificate',
        index: 'AdminSslCertificate_customerId_idx_b2a8a46c',
        columns: ['customerId'],
      }),
      this.createIndex({
        table: 'AdminSslCertificate',
        index: 'AdminSslCertificate_status_idx_e98638ab',
        columns: ['status'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
