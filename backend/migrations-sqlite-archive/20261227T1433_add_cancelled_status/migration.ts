#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/20051e20521446c3ccebd8c591c48d65e2972433a6f5b125ade66d1816e06567/contract';
import endContract from '../../snapshots/20051e20521446c3ccebd8c591c48d65e2972433a6f5b125ade66d1816e06567/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/ccbaac4a45ee4f477254d0c44c8df77b24ac05f0cf750cccefca909d22e8212b/contract';
import startContract from '../../snapshots/ccbaac4a45ee4f477254d0c44c8df77b24ac05f0cf750cccefca909d22e8212b/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [];
  }
}

MigrationCLI.run(import.meta.url, M);
