import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { db as prismaClient } from './db.js';
import {
  orm,
  transaction,
  type OrmNamespace,
  type TransactionContext,
} from './orm.js';

/**
 * Makes the Prisma 8 client injectable anywhere in the app:
 *
 * ```ts
 * constructor(private readonly prisma: PrismaService) {}
 * const users = await this.prisma.orm.User.select('id', 'email').all();
 * ```
 *
 * `orm` is the provider-neutral model namespace (`db.orm.User` on SQLite,
 * `db.orm.public.User` on Postgres), so no repository needs to know which
 * database it talks to. The client itself is the module-level singleton from
 * `db.ts`, so the whole process shares one connection. It opens lazily on the
 * first query and is closed when the application shuts down.
 */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly db: typeof prismaClient = prismaClient;
  readonly orm: OrmNamespace = orm;

  transaction<T>(fn: (tx: TransactionContext) => Promise<T>): Promise<T> {
    return transaction(fn);
  }

  onModuleDestroy(): Promise<void> {
    return this.db.close();
  }
}
