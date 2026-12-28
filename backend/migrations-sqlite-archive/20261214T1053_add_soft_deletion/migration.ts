#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/302bf1917047b92d95fe80503fb0b19249dc1f7329b60fa70c17a408238aacab/contract';
import endContract from '../../snapshots/302bf1917047b92d95fe80503fb0b19249dc1f7329b60fa70c17a408238aacab/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/a08df42e202211e0b0d5679383f23a52a58e916fb5fa9dfc2c65f884e878cb57/contract';
import startContract from '../../snapshots/a08df42e202211e0b0d5679383f23a52a58e916fb5fa9dfc2c65f884e878cb57/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        table: 'AdminCustomer',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminCustomer',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminDomain',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminDomain',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminInvoice',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminInvoice',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminOrder',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminOrder',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminProduct',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminProduct',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminService',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminService',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminTransaction',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminTransaction',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminVps',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AdminVps',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Coupon',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Coupon',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'CouponPromotion',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'CouponPromotion',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'CustomerAddress',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'CustomerAddress',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'DNSZone',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'DNSZone',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'DnsRecord',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'DnsRecord',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Domain',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Domain',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'HostingService',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'HostingService',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Order',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Order',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'PortalProfile',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'PortalProfile',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Product',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Product',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'ProductCategory',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'ProductCategory',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Promotion',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Promotion',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'StaffMember',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'StaffMember',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Subscription',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Subscription',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Ticket',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'Ticket',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'User',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'User',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'VpsServer',
        column: {
          name: 'deletedAt',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/datetime-temporal@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'VpsServer',
        column: {
          name: 'deletedBy',
          typeSql: 'INTEGER',
          codecRef: { codecId: 'sqlite/integer@1' },
          nullable: true,
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
