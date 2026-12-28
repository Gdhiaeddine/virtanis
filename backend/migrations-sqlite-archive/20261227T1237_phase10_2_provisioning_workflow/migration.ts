#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/cd28fe162e5e7e8a0d832b1740413a10004d5612497b627f0a97d00c6f92fe1e/contract';
import startContract from '../../snapshots/cd28fe162e5e7e8a0d832b1740413a10004d5612497b627f0a97d00c6f92fe1e/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/f344a7a3f32fbb26f1a613ddf6d24e6b24c18024b9a1466d9345470d95113b48/contract';
import endContract from '../../snapshots/f344a7a3f32fbb26f1a613ddf6d24e6b24c18024b9a1466d9345470d95113b48/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        table: 'Invoice',
        column: {
          name: 'nifNumber',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Invoice',
        column: {
          name: 'rcNumber',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Invoice',
        column: {
          name: 'taxExempt',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: false },
          codecRef: { codecId: 'sqlite/boolean@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'Invoice',
        column: {
          name: 'taxNote',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Invoice',
        column: {
          name: 'taxRate',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: '19' },
          codecRef: { codecId: 'sqlite/decimal@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'Invoice',
        column: {
          name: 'tvaNumber',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'amountDzd',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: '0' },
          codecRef: { codecId: 'sqlite/decimal@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'category',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'web' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'completedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'currentStep',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'pending' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'dispatchCount',
          typeSql: 'INTEGER',
          default: { kind: 'literal', value: '0' },
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'domainName',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: '' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'email',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: '' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'lastDispatchAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'paymentMethod',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'chargily' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'planId',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: '' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'planName',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: '' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'providerData',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/json@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'providerId',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'ProvisioningJob',
        column: {
          name: 'providerRef',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
      this.createIndex({
        table: 'ProvisioningJob',
        index: 'ProvisioningJob_status_updatedAt_idx_29f913bb',
        columns: ['status', 'updatedAt'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
