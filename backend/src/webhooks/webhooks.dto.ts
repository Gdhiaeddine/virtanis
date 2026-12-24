/** The Chargily Pay webhook event payload. */
export interface ChargilyWebhookEvent {
  type?: string;
  data?: {
    id?: string;
    amount?: number;
    currency?: string;
    status?: string;
    metadata?: Record<string, string>;
  };
}

/** Supported Chargily webhook event types. */
export const CHARGILY_EVENT_TYPES = {
  PAID: 'checkout.paid',
  EXPIRED: 'checkout.expired',
  FAILED: 'checkout.failed',
  CANCELED: 'checkout.canceled',
} as const;
