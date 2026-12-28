#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/4806203f6fc524ce69d30be79890cb816560375b11478c0d42e02e24f3ae6d79/contract';
import startContract from '../../snapshots/4806203f6fc524ce69d30be79890cb816560375b11478c0d42e02e24f3ae6d79/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/a08df42e202211e0b0d5679383f23a52a58e916fb5fa9dfc2c65f884e878cb57/contract';
import endContract from '../../snapshots/a08df42e202211e0b0d5679383f23a52a58e916fb5fa9dfc2c65f884e878cb57/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [];
  }
}

MigrationCLI.run(import.meta.url, M);
