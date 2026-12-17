import type { EventEmitter } from 'node:events';
import { redactSecrets } from './log-sanitizer.js';

/** How long the same error on the same emitter stays suppressed. */
const THROTTLE_MS = 60_000;

const lastLogged = new Map<string, { message: string; at: number }>();

/**
 * Turn a connection error into one readable line. A failed connection to
 * localhost surfaces as an `AggregateError` whose `message` is empty, so fall
 * back to the wrapped errors (which carry the actual ECONNREFUSED detail).
 */
export function describeErrorEvent(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const inner = (error as Error & { errors?: unknown[] }).errors;
  if (Array.isArray(inner) && inner.length > 0) {
    const parts = inner.map((e) => (e instanceof Error ? e.message : String(e)));
    return `${error.name}: ${[...new Set(parts)].join('; ')}`;
  }
  return error.message || error.name;
}

/**
 * BullMQ queues and workers, and the raw ioredis clients, re-emit connection
 * errors as `error` events. `EventEmitter` throws when an `error` event has
 * no listener (BullMQ then falls back to `console.error`, ioredis prints
 * `[ioredis] Unhandled error event`), so an unreachable Redis turns into a
 * raw stack trace on every reconnect attempt. Attaching a listener keeps that
 * out of the logs, and the throttle keeps a Redis outage at one line per
 * emitter per minute instead of one line per retry.
 */
export function attachErrorHandler(
  emitter: EventEmitter,
  name: string,
  log: (line: string) => void,
): void {
  emitter.on('error', (error: unknown) => {
    const message = redactSecrets(describeErrorEvent(error));
    const now = Date.now();
    const last = lastLogged.get(name);
    if (last && last.message === message && now - last.at < THROTTLE_MS) {
      return;
    }
    lastLogged.set(name, { message, at: now });
    log(message);
  });
}
