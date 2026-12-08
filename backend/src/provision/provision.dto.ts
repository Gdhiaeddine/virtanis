/** POST /api/provision request body. */
export interface ProvisionBody {
  orderId?: string;
  planId?: string;
  planName?: string;
  category?: 'web' | 'vps';
  domainName?: string;
  totalAmountDzd?: number;
  paymentMethod?: string;
}

/** Input for provisioning one paid order into the portal. */
export interface ProvisionOrderInput {
  orderId: string;
  userId?: string;
  email: string;
  fullName: string;
  planId: string;
  planName: string;
  category: 'web' | 'vps';
  domainName: string;
  totalAmountDzd: number;
  paymentMethod: string;
}
