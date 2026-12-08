export type PaymentMethod = 'chargily' | 'baridimob' | 'international';
export type DomainOption = 'new' | 'existing' | 'subdomain';

/** POST /api/checkout request body. */
export interface CheckoutPayload {
  planId: string;
  locale?: 'en' | 'fr';
  fullName: string;
  email: string;
  phone: string;
  company?: string;
  domainOption: DomainOption;
  domainName?: string;
  paymentMethod: PaymentMethod;
  receiptRef?: string;
  notes?: string;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  email: string;
  planId: string;
  planName: string;
  category: 'web' | 'vps';
  domain: string;
  status: 'active' | 'pending_verification' | 'suspended';
  priceDzd: number;
  billingPeriod: 'year' | 'month';
  renewsAt: string;
  usage: {
    diskUsedGb: number;
    mailboxesUsed: number;
    databasesUsed: number;
    subdomainsUsed: number;
  };
  createdAt: string;
}

export interface OrderRecord {
  orderId: string;
  userId?: string;
  email: string;
  fullName: string;
  phone: string;
  planId: string;
  planName: string;
  category: 'web' | 'vps';
  domainOption: string;
  domainName: string;
  domainPriceDzd: number;
  totalAmountDzd: number;
  paymentMethod: string;
  receiptRef?: string;
  status: 'paid' | 'pending_verification';
  createdAt: string;
}

/** Input for recording a completed order plus its subscription. */
export interface RecordOrderInput {
  orderId: string;
  userId?: string;
  email: string;
  fullName: string;
  phone: string;
  planId: string;
  planName: string;
  category: 'web' | 'vps';
  domainOption: string;
  domainName: string;
  domainPriceDzd: number;
  totalAmountDzd: number;
  paymentMethod: string;
  receiptRef?: string;
  priceDzd: number;
  billingPeriod: 'year' | 'month';
  status: 'paid' | 'pending_verification';
}
