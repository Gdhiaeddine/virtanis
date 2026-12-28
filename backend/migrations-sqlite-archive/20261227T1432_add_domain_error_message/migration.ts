#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/927d62d160487b4bc5ea126086c29d3c83a79e6554b123902f172427b56902e9/contract';
import startContract from '../../snapshots/927d62d160487b4bc5ea126086c29d3c83a79e6554b123902f172427b56902e9/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/ccbaac4a45ee4f477254d0c44c8df77b24ac05f0cf750cccefca909d22e8212b/contract';
import endContract from '../../snapshots/ccbaac4a45ee4f477254d0c44c8df77b24ac05f0cf750cccefca909d22e8212b/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        table: 'Domain',
        column: {
          name: 'errorMessage',
          typeSql: 'TEXT',
          codecRef: { codecId: 'sqlite/text@1' },
          nullable: true,
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
