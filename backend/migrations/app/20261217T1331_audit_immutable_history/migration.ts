#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/81ed7979ad421a10d2808c36f3e7b3f7cae4d819ed270078391918b9611c0a8b/contract';
import endContract from '../../snapshots/81ed7979ad421a10d2808c36f3e7b3f7cae4d819ed270078391918b9611c0a8b/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/ef93c05de59222b91d8896e1d00a56c89d1926fa4bb8c18787fb55f1ece689ef/contract';
import startContract from '../../snapshots/ef93c05de59222b91d8896e1d00a56c89d1926fa4bb8c18787fb55f1ece689ef/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      // Add prevHash and hash columns to AuditLogEntry
      this.addColumn({
        table: 'AuditLogEntry',
        column: {
          name: 'prevHash',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
      this.addColumn({
        table: 'AuditLogEntry',
        column: {
          name: 'hash',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);