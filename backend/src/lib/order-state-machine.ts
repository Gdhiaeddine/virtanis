/**
 * Order lifecycle state machine.
 *
 * Defines all valid order statuses and the transitions permitted between them.
 * Only valid state transitions may be executed; any attempt to move an order
 * to an invalid target status is rejected.
 *
 * Primary happy path:
 *   PENDING_PAYMENT → PAYMENT_REVIEW → PAID → PROVISIONING → ACTIVE
 *
 * Terminal / exception states:
 *   PAYMENT_FAILED, PROVISIONING_FAILED, CANCELLED, REFUNDED, EXPIRED
 *
 * Reversible / intermediate states:
 *   REFUND_PENDING → REFUNDED or ACTIVE (refund reversed)
 *   SUSPENDED → ACTIVE (unsuspend) or EXPIRED
 */

export type OrderStatus =
  | 'Pending_Payment'
  | 'Payment_Review'
  | 'Paid'
  | 'Provisioning'
  | 'Active'
  | 'Payment_Failed'
  | 'Provisioning_Failed'
  | 'Cancelled'
  | 'Refund_Pending'
  | 'Refunded'
  | 'Suspended'
  | 'Expired';

/**
 * Map of source status → set of valid target statuses.
 */
const VALID_TRANSITIONS: ReadonlyMap<OrderStatus, ReadonlySet<OrderStatus>> =
  new Map([
    [
      'Pending_Payment',
      new Set(['Payment_Review', 'Payment_Failed', 'Cancelled']),
    ],
    [
      'Payment_Review',
      new Set(['Paid', 'Payment_Failed', 'Cancelled']),
    ],
    [
      'Paid',
      new Set(['Provisioning', 'Cancelled', 'Refund_Pending']),
    ],
    [
      'Provisioning',
      new Set(['Active', 'Provisioning_Failed', 'Cancelled']),
    ],
    [
      'Active',
      new Set(['Suspended', 'Expired', 'Refund_Pending']),
    ],
    [
      'Suspended',
      new Set(['Active', 'Expired']),
    ],
    [
      'Refund_Pending',
      new Set(['Refunded', 'Active']),
    ],
    // Terminal states: no outgoing transitions
    ['Payment_Failed', new Set()],
    ['Provisioning_Failed', new Set()],
    ['Cancelled', new Set()],
    ['Refunded', new Set()],
    ['Expired', new Set()],
  ]);

/**
 * All defined order statuses.
 */
export const ALL_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set(
  VALID_TRANSITIONS.keys(),
);

/**
 * Check whether a transition from `from` to `to` is valid.
 */
export function isValidOrderTransition(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  const targets = VALID_TRANSITIONS.get(from);
  return targets ? targets.has(to) : false;
}

/**
 * Returns all valid target statuses for a given source status.
 */
export function validOrderTargets(
  from: OrderStatus,
): ReadonlySet<OrderStatus> {
  return VALID_TRANSITIONS.get(from) ?? new Set();
}

/**
 * Human-readable label for each status (used in the admin UI).
 */
export const ORDER_STATUS_LABELS: ReadonlyMap<OrderStatus, string> = new Map([
  ['Pending_Payment', 'Pending Payment'],
  ['Payment_Review', 'Payment Review'],
  ['Paid', 'Paid'],
  ['Provisioning', 'Provisioning'],
  ['Active', 'Active'],
  ['Payment_Failed', 'Payment Failed'],
  ['Provisioning_Failed', 'Provisioning Failed'],
  ['Cancelled', 'Cancelled'],
  ['Refund_Pending', 'Refund Pending'],
  ['Refunded', 'Refunded'],
  ['Suspended', 'Suspended'],
  ['Expired', 'Expired'],
]);

/**
 * CSS-friendly badge class for each status.
 */
export const ORDER_STATUS_BADGE_CLASSES: ReadonlyMap<OrderStatus, string> =
  new Map([
    ['Pending_Payment', 'bg-amber-50 text-amber-700 border-amber-200'],
    ['Payment_Review', 'bg-amber-100 text-amber-800 border-amber-200'],
    ['Paid', 'bg-emerald-50 text-emerald-700 border-emerald-200'],
    ['Provisioning', 'bg-blue-50 text-blue-700 border-blue-200'],
    ['Active', 'bg-emerald-50 text-emerald-700 border-emerald-200'],
    ['Payment_Failed', 'bg-rose-50 text-rose-700 border-rose-200'],
    ['Provisioning_Failed', 'bg-rose-50 text-rose-700 border-rose-200'],
    ['Cancelled', 'bg-zinc-100 text-zinc-600 border-zinc-200'],
    ['Refund_Pending', 'bg-amber-100 text-amber-800 border-amber-200'],
    ['Refunded', 'bg-purple-50 text-purple-700 border-purple-200'],
    ['Suspended', 'bg-rose-50 text-rose-700 border-rose-200'],
    ['Expired', 'bg-zinc-200 text-zinc-700 border-zinc-300'],
  ]);

export type OrderTransitionResult = {
  ok: true;
  from: OrderStatus;
  to: OrderStatus;
} | {
  ok: false;
  from: OrderStatus;
  to: OrderStatus;
  reason: string;
};

/**
 * Attempt to transition an order from `from` to `to`. Returns a result
 * indicating success or failure with a reason. Does not mutate any state.
 */
export function executeOrderTransition(
  from: OrderStatus,
  to: OrderStatus,
): OrderTransitionResult {
  if (from === to) {
    return { ok: false, from, to, reason: 'Order is already in this status.' };
  }
  if (!isValidOrderTransition(from, to)) {
    return {
      ok: false,
      from,
      to,
      reason: `Invalid transition from ${from} to ${to}.`,
    };
  }
  return { ok: true, from, to };
}
