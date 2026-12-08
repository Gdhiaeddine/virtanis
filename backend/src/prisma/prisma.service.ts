import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { SqliteClient } from '@prisma/orm-sqlite/runtime';
import type { Contract } from './contract.d.js';
import { db } from './db.js';

/**
 * Makes the Prisma 8 client injectable anywhere in the app:
 *
 * ```ts
 * constructor(private readonly prisma: PrismaService) {}
 * const users = await this.prisma.db.orm.User.select('id', 'email').all();
 * ```
 *
 * The client itself is the module-level singleton from `db.ts`, so the whole
 * process shares one connection. It opens lazily on the first query and is
 * closed when the application shuts down.
 */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly db: SqliteClient<Contract> = db;

  onModuleDestroy(): Promise<void> {
    return this.db.close();
  }
}
