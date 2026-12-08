/** The Chargily Pay `checkout.paid` webhook event payload. */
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
