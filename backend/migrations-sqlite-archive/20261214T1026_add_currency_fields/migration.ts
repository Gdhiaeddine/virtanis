#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/4806203f6fc524ce69d30be79890cb816560375b11478c0d42e02e24f3ae6d79/contract';
import endContract from '../../snapshots/4806203f6fc524ce69d30be79890cb816560375b11478c0d42e02e24f3ae6d79/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/4e84acff233e0208d4e7f9b294cd5e8eff2bbda56f38c2dfc974bf8566d22938/contract';
import startContract from '../../snapshots/4e84acff233e0208d4e7f9b294cd5e8eff2bbda56f38c2dfc974bf8566d22938/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        table: 'AddonProduct',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'AdminCustomer',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'AdminDomain',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'AdminInvoice',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'AdminOrder',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'AdminProduct',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'AdminService',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'AdminTransaction',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'AdminVps',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'Coupon',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'CouponPromotion',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'CreditNote',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'Domain',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'DomainPricing',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'Invoice',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'InvoiceItem',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'Order',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'OrderItem',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'PaymentAttempt',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'PaymentVerification',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'PaymentVerificationItem',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'PriceHistory',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'Promotion',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'RefundRequest',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'Subscription',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'Transaction',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
      this.addColumn({
        table: 'VpsServer',
        column: {
          name: 'currency',
          typeSql: 'TEXT',
          default: { kind: 'literal', value: 'DZD' },
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: false,
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
