/**
 * Chargily Pay v2 API client.
 *
 * Provides methods to query checkout status and process refunds against the
 * Chargily Pay gateway. All gateway calls are side-effect free reads or
 * explicitly initiated refunds — the authoritative payment confirmation
 * always comes from Chargily webhooks, never from a frontend redirect.
 *
 * Environment variables:
 *   CHARGILY_API_KEY   - Secret key used to authenticate API calls
 *   CHARGILY_MODE      - "live" or "test" (default: "test")
 */

import { formatErrorForLog } from '../common/log-sanitizer.js';

const BASE_URL = (mode: string) =>
  mode === 'live'
    ? 'https://pay.chargily.net/api/v2'
    : 'https://pay.chargily.net/test/api/v2';

/** Status values returned by the Chargily API for a checkout. */
export type ChargilyCheckoutStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'expired'
  | 'canceled';

export interface ChargilyCheckout {
  id: string;
  amount: number;
  currency: string;
  status: ChargilyCheckoutStatus;
  metadata?: Record<string, string>;
  created_at?: string;
  updated_at?: string;
}

export interface ChargilyRefundResult {
  id: string;
  status: string;
  amount: number;
  currency: string;
  checkout_id: string;
}

function chargilyHeaders(apiKey: string): HeadersInit {
  return {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
}

/**
 * Query the Chargily API for the current status of a checkout.
 * Returns the normalized checkout record or null if not found.
 */
export async function getChargilyCheckout(
  apiKey: string,
  checkoutId: string,
  mode: string = 'test',
): Promise<ChargilyCheckout | null> {
  const url = `${BASE_URL(mode)}/checkouts/${encodeURIComponent(checkoutId)}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'GET',
      headers: chargilyHeaders(apiKey),
    });
  } catch (err) {
    console.error(
      'Chargily API checkout query failed:',
      formatErrorForLog(err),
    );
    return null;
  }

  if (res.status === 404) return null;
  if (!res.ok) {
    console.error(
      `Chargily API returned ${res.status} for checkout ${checkoutId}`,
    );
    return null;
  }

  const data = (await res.json()) as ChargilyCheckout;
  return data;
}

/**
 * Process a refund through the Chargily API.
 * Returns the refund result or throws on failure.
 */
export async function refundChargilyCheckout(
  apiKey: string,
  checkoutId: string,
  amountDzd: number,
  mode: string = 'test',
): Promise<ChargilyRefundResult> {
  const url = `${BASE_URL(mode)}/refunds`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: chargilyHeaders(apiKey),
      body: JSON.stringify({
        checkout_id: checkoutId,
        amount: amountDzd,
        currency: 'DZD',
      }),
    });
  } catch (err) {
    console.error('Chargily refund API call failed:', formatErrorForLog(err));
    throw new Error('Refund request failed.');
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.error(
      `Chargily refund API returned ${res.status}: ${body}`,
    );
    throw new Error(`Refund failed: ${res.status}`);
  }

  return (await res.json()) as ChargilyRefundResult;
}

/**
 * Maps a Chargily checkout status to our internal order status.
 */
export function mapChargilyStatusToOrderStatus(
  status: ChargilyCheckoutStatus,
): 'Paid' | 'Payment_Failed' | 'Expired' | 'Pending_Payment' {
  switch (status) {
    case 'paid':
      return 'Paid';
    case 'failed':
      return 'Payment_Failed';
    case 'expired':
      return 'Expired';
    case 'canceled':
      return 'Payment_Failed';
    default:
      return 'Pending_Payment';
  }
}
