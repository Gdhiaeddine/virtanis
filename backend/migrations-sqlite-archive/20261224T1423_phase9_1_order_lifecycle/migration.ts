#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/83347caa244e6764cb917a5cd3ee7400471db30192f41232061b41b54bd77d27/contract';
import startContract from '../../snapshots/83347caa244e6764cb917a5cd3ee7400471db30192f41232061b41b54bd77d27/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/cd28fe162e5e7e8a0d832b1740413a10004d5612497b627f0a97d00c6f92fe1e/contract';
import endContract from '../../snapshots/cd28fe162e5e7e8a0d832b1740413a10004d5612497b627f0a97d00c6f92fe1e/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [];
  }
}

MigrationCLI.run(import.meta.url, M);
