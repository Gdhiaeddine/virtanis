import { Temporal } from 'temporal-polyfill';
import type { TransactionContext } from './orm.js';

export type { TransactionContext };

/**
 * Snapshot collections are derived read models: services still mutate one
 * in-memory object per request, and this module writes back only the rows that
 * actually changed. Every snapshot table has an `id` primary key, so one
 * generic reconciler covers them all.
 */

export type Columns = Record<string, any>;

interface WhereClause {
  all(): Promise<any[]>;
  first(): Promise<any | null>;
  update(values: Columns): Promise<unknown>;
  delete(): Promise<unknown>;
}

interface ModelApi {
  where(where: Columns): WhereClause;
  create(values: Columns): Promise<any>;
}

export interface CollectionPlan<T> {
  /** ORM model name, e.g. `AdminCustomer`. */
  model: string;
  /** Snapshot id of a record. */
  id: (record: T) => string;
  /** Snapshot id of a stored row. */
  keyOf: (row: any) => string;
  /** Stored row -> snapshot record. */
  project: (row: any) => T;
  /** Snapshot record -> writable columns (primary key excluded). */
  columns: (record: T) => Columns;
  /** Extra columns written only on insert (owner ids, required relations). */
  insertOnly?: (record: T) => Promise<Columns> | Columns;
  /** Append-only collections are never updated or deleted. */
  appendOnly?: boolean;
}

function model(tx: TransactionContext, name: string): ModelApi {
  return (tx.orm as unknown as Record<string, ModelApi>)[name];
}

export function sameSnapshot(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Makes the stored rows match the snapshot records: inserts what is new,
 * updates only what changed, and deletes rows the snapshot no longer lists.
 */
export async function syncCollection<T>(
  tx: TransactionContext,
  plan: CollectionPlan<T>,
  rows: any[],
  records: T[],
): Promise<void> {
  const api = model(tx, plan.model);
  const stored = new Map<string, any>();
  for (const row of rows) stored.set(plan.keyOf(row), row);

  const seen = new Set<string>();
  for (const record of records) {
    const key = plan.id(record);
    if (seen.has(key)) continue;
    seen.add(key);

    const row = stored.get(key);
    if (!row) {
      await api.create({
        ...plan.columns(record),
        ...(await plan.insertOnly?.(record)),
      });
      continue;
    }

    if (plan.appendOnly) continue;
    if (sameSnapshot(plan.project(row), record)) continue;
    await api.where({ id: row.id }).update(plan.columns(record));
  }

  if (plan.appendOnly) return;
  for (const row of rows) {
    if (!seen.has(plan.keyOf(row))) {
      await api.where({ id: row.id }).delete();
    }
  }
}

/** `DatetimeTemporal` columns arrive as `Temporal.Instant`; the API speaks ISO strings. */
export function iso(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

/** A calendar day for the snapshot's `YYYY-MM-DD` fields. */
export function day(value: unknown): string {
  return iso(value).slice(0, 10);
}

/** Snapshot date strings (day or ISO) back to an instant for `DatetimeTemporal`. */
export function instantOf(value: unknown): Temporal.Instant {
  if (value instanceof Temporal.Instant) return value;
  if (value instanceof Date) return Temporal.Instant.from(value.toISOString());
  if (typeof value === 'number') return Temporal.Instant.fromEpochMilliseconds(value);
  if (typeof value === 'string' && value.trim() !== '') {
    const text = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      return Temporal.PlainDate.from(text)
        .toZonedDateTime('Africa/Algiers')
        .toInstant();
    }
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) {
      return Temporal.Instant.from(parsed.toISOString());
    }
  }
  return Temporal.Now.instant();
}

/** `temporal.UpdatedAt` columns take a plain `Date`. */
export function dateOf(value: unknown): Date {
  return new Date(Number(instantOf(value).epochMilliseconds));
}

/** Json columns hold either a parsed value or the JSON text the old stores wrote. */
export function jsonOf<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function numberOf(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}
