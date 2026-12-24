import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  Matches,
} from 'class-validator';
import { Transform } from 'class-transformer';

/** Sanitize string: trim and remove control characters */
function sanitizeString(value: string): string {
  if (typeof value !== 'string') return value;
  return value.trim().replace(/[\x00-\x1F\x7F]/g, '');
}

export enum PaymentMethod {
  Chargily = 'chargily',
  Baridimob = 'baridimob',
  International = 'international',
}

export enum DomainOption {
  New = 'new',
  Existing = 'existing',
  Subdomain = 'subdomain',
}

/** POST /api/checkout request body. */
export class CheckoutPayload {
  @IsString()
  @IsNotEmpty({ message: 'Plan ID is required' })
  @MaxLength(50)
  planId: string;

  @IsOptional()
  @IsEnum(['en', 'fr'], { message: 'Locale must be en or fr' })
  locale?: 'en' | 'fr';

  @IsString()
  @IsNotEmpty({ message: 'Full name is required' })
  @MinLength(2, { message: 'Full name must be at least 2 characters' })
  @MaxLength(100, { message: 'Full name is too long' })
  @Transform(({ value }) => sanitizeString(value))
  @Matches(/^[\p{L}\p{N}\s\-'.]+$/u, { message: 'Full name contains invalid characters' })
  fullName: string;

  @IsEmail({}, { message: 'Invalid email format' })
  @Transform(({ value }) => sanitizeString(value).toLowerCase())
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Phone is required' })
  @MinLength(8, { message: 'Phone must be at least 8 characters' })
  @MaxLength(20, { message: 'Phone is too long' })
  @Transform(({ value }) => sanitizeString(value))
  @Matches(/^[\d\s+\-()]{8,}$/, { message: 'Invalid phone format' })
  phone: string;

  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'Company name is too long' })
  @Transform(({ value }) => sanitizeString(value))
  company?: string;

  /** Billing period: year or month. Defaults to the plan's configured period. */
  @IsOptional()
  @IsEnum(['year', 'month'], { message: 'Billing period must be year or month' })
  billingPeriod?: 'year' | 'month';

  /** Optional coupon code to apply to the order. */
  @IsOptional()
  @IsString()
  @MaxLength(50, { message: 'Coupon code is too long' })
  @Transform(({ value }) => sanitizeString(value))
  couponCode?: string;

  @IsEnum(DomainOption, { message: 'Invalid domain option' })
  domainOption: DomainOption;

  @IsOptional()
  @IsString()
  @MaxLength(253, { message: 'Domain name is too long' })
  @Transform(({ value }) => sanitizeString(value).toLowerCase())
  @Matches(/^([a-z0-9-]+\.)+[a-z]{2,}$/, { message: 'Invalid domain format' })
  domainName?: string;

  @IsEnum(PaymentMethod, { message: 'Invalid payment method' })
  paymentMethod: PaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'Receipt reference is too long' })
  @Transform(({ value }) => sanitizeString(value))
  receiptRef?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: 'Notes are too long' })
  @Transform(({ value }) => sanitizeString(value))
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