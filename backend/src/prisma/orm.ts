import { db } from './db.js';

/**
 * The contract's models, typed once. The SQLite client is the type source
 * because both targets generate the same models, fields and codecs; only the
 * addressing differs.
 */
export type OrmNamespace = typeof db.orm extends { public: infer P }
  ? P
  : typeof db.orm;

/**
 * SQLite exposes the contract's models directly on `db.orm`; Postgres nests
 * them under the storage namespace (`db.orm.public`). Both shapes funnel
 * through here, so repository code writes `orm.User` exactly once.
 */
export function pickOrm(namespace: unknown): OrmNamespace {
  return ((namespace as Record<string, unknown>)['public'] ??
    namespace) as OrmNamespace;
}

export const orm: OrmNamespace = pickOrm(db.orm);

/** What a repository sees inside `transaction()`: the same normalised models. */
export interface TransactionContext {
  readonly orm: OrmNamespace;
}

export function transaction<T>(
  fn: (tx: TransactionContext) => Promise<T>,
): Promise<T> {
  return db.transaction((tx) => fn({ orm: pickOrm(tx.orm) })) as Promise<T>;
}
