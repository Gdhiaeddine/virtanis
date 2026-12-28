import 'dotenv/config';
import { Temporal } from 'temporal-polyfill';
import sqlite from '@prisma/orm-sqlite/runtime';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson as sqliteContractFromJson } from '@prisma/orm-sqlite/static';
import { contractFromJson as postgresContractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json' with { type: 'json' };

const url = process.env['DATABASE_URL']!;

/**
 * Prisma 8's `DatetimeTemporal` codec resolves the Temporal implementation from
 * the global scope. Without this line every temporal read fails with
 * `RUNTIME.TEMPORAL_UNAVAILABLE`, so it is installed here, before any client is
 * built. A native implementation, when the runtime has one, wins.
 */
const scope = globalThis as { Temporal?: typeof Temporal };
scope.Temporal ??= Temporal;

/** `postgres://` / `postgresql://` URLs select Postgres; anything else is a SQLite file path. */
export const isPostgres = /^postgres(ql)?:\/\//.test(url);

/** The emitted contract, validated once for the active target. */
export const contract: Contract = isPostgres
  ? postgresContractFromJson<Contract>(contractJson)
  : sqliteContractFromJson<Contract>(contractJson);

/**
 * One client, two targets, chosen by `DATABASE_URL`: a file path for SQLite in
 * development, a connection URL for Postgres in staging and production. Both
 * targets emit the same models and field types from `contract.prisma`; only the
 * ORM addressing differs (`db.orm.User` vs `db.orm.public.User`), and `orm.ts`
 * normalises that in one place.
 *
 * The annotation keeps declaration emit portable: the factory's inferred type
 * names an internal collection-class type that is not exported.
 */
export type DbClient = ReturnType<typeof postgres<Contract>>;

export const db: DbClient = isPostgres
  ? postgres({ contract, url })
  : (sqlite({ contract, path: url }) as unknown as DbClient);
