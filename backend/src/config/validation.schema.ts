import { z } from 'zod';

/**
 * Environment-specific validation schemas
 * Each environment has different required variables
 */

const baseSchema = z.object({
  // Core
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  APP_URL: z.string().url(),
  API_URL: z.string().url(),

  // Database
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // Redis
  REDIS_URL: z.string().url().default('redis://localhost:6379'),

  // CORS
  CORS_ORIGIN: z.string().min(1, 'CORS_ORIGIN is required'),

  // Secrets (minimum 32 chars for security)
  APP_SECRET: z.string().min(32, 'APP_SECRET must be at least 32 characters'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters').optional(),

  // Chargily Pay
  CHARGILY_API_KEY: z.string().min(1, 'CHARGILY_API_KEY is required'),
  CHARGILY_WEBHOOK_SECRET: z.string().min(1, 'CHARGILY_WEBHOOK_SECRET is required'),
  CHARGILY_MODE: z.enum(['test', 'live']).default('test'),

  // Cron
  CRON_SECRET: z.string().min(16, 'CRON_SECRET must be at least 16 characters'),

  // Observability
  OBSERVE_APP_KEY: z.string().optional(),
  OBSERVE_APP_SECRET: z.string().optional(),

  // Email (optional in dev; Brevo primary, Resend fallback)
  BREVO_API_KEY: z.string().optional(),
  BREVO_FROM_EMAIL: z.string().email().optional(),
  SUPPORT_NOTIFICATION_EMAIL: z.string().email().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().email().optional(),

  // Providers (sandbox by default)
  PANEL_PROVIDER: z.enum(['hestiacp', 'cyberpanel', 'directadmin', 'sandbox']).default('sandbox'),
  DNS_PROVIDER: z.enum(['cloudflare', 'route53', 'sandbox']).default('sandbox'),

  // Panel (required when PANEL_PROVIDER != sandbox)
  PANEL_API_URL: z.string().url().optional(),
  PANEL_API_KEY: z.string().optional(),
  PANEL_SERVER_HOST: z.string().optional(),
  PANEL_SERVER_IP: z.string().optional(),
  PANEL_PUBLIC_URL: z.string().url().optional(),

  // Proxmox (required for VPS provisioning)
  PROXMOX_API_URL: z.string().url().optional(),
  PROXMOX_TOKEN_ID: z.string().optional(),
  PROXMOX_TOKEN_SECRET: z.string().optional(),
  PROXMOX_NODE: z.string().optional(),
  PROXMOX_PUBLIC_CONSOLE_URL: z.string().url().optional(),

  // DNS Provider
  CLOUDFLARE_API_TOKEN: z.string().optional(),
  CLOUDFLARE_ACCOUNT_ID: z.string().optional(),

  // cPanel/WHM
  WHM_HOST: z.string().optional(),
  WHM_USERNAME: z.string().optional(),
  WHM_API_TOKEN: z.string().optional(),
});

/**
 * Production-specific schema - all provider credentials required
 */
const productionSchema = baseSchema.extend({
  NODE_ENV: z.literal('production'),
  // Provider credentials required in production
  PANEL_API_URL: z.string().url(),
  PANEL_API_KEY: z.string().min(1),
  PANEL_SERVER_HOST: z.string().min(1),
  PANEL_SERVER_IP: z.string().min(1),
  PANEL_PUBLIC_URL: z.string().url(),
  PROXMOX_API_URL: z.string().url(),
  PROXMOX_TOKEN_ID: z.string().min(1),
  PROXMOX_TOKEN_SECRET: z.string().min(1),
  PROXMOX_NODE: z.string().min(1),
  CLOUDFLARE_API_TOKEN: z.string().min(1),
  CLOUDFLARE_ACCOUNT_ID: z.string().min(1),
  // Email required in production
  RESEND_API_KEY: z.string().min(1),
  EMAIL_FROM: z.string().email(),
  // Chargily live mode
  CHARGILY_MODE: z.literal('live'),
});

/**
 * Staging schema - providers required but test mode
 */
const stagingSchema = baseSchema.extend({
  NODE_ENV: z.literal('staging'),
  PANEL_API_URL: z.string().url(),
  PANEL_API_KEY: z.string().min(1),
  PANEL_SERVER_HOST: z.string().min(1),
  PANEL_SERVER_IP: z.string().min(1),
  PANEL_PUBLIC_URL: z.string().url(),
  PROXMOX_API_URL: z.string().url(),
  PROXMOX_TOKEN_ID: z.string().min(1),
  PROXMOX_TOKEN_SECRET: z.string().min(1),
  PROXMOX_NODE: z.string().min(1),
  CLOUDFLARE_API_TOKEN: z.string().min(1),
  CLOUDFLARE_ACCOUNT_ID: z.string().min(1),
  RESEND_API_KEY: z.string().min(1),
  EMAIL_FROM: z.string().email(),
  CHARGILY_MODE: z.literal('test'),
});

/**
 * Development/Test schema - optional with dev defaults (sandbox mode)
 */
const developmentSchema = baseSchema
  .extend({
    NODE_ENV: z.enum(['development', 'test']),
  })
  .partial()
  .transform((data) => ({
    NODE_ENV: data.NODE_ENV ?? 'development',
    APP_URL: data.APP_URL ?? 'http://localhost:3000',
    API_URL: data.API_URL ?? 'http://localhost:3001',
    DATABASE_URL: data.DATABASE_URL ?? './dev.db',
    REDIS_URL: data.REDIS_URL ?? 'redis://localhost:6379',
    CORS_ORIGIN: data.CORS_ORIGIN ?? 'http://localhost:3000,http://localhost:3001',
    APP_SECRET: data.APP_SECRET ?? 'dev-app-secret-change-me-min-32-characters-long',
    SESSION_SECRET: data.SESSION_SECRET ?? 'dev-session-secret-change-me-min-32-characters-long',
    CHARGILY_API_KEY: data.CHARGILY_API_KEY ?? 'chargily_test_dev',
    CHARGILY_WEBHOOK_SECRET: data.CHARGILY_WEBHOOK_SECRET ?? 'whsec_test_dev',
    CHARGILY_MODE: data.CHARGILY_MODE ?? 'test',
    CRON_SECRET: data.CRON_SECRET ?? 'dev-cron-secret-min-16-chars',
    OBSERVE_APP_KEY: data.OBSERVE_APP_KEY,
    OBSERVE_APP_SECRET: data.OBSERVE_APP_SECRET,
    RESEND_API_KEY: data.RESEND_API_KEY,
    EMAIL_FROM: data.EMAIL_FROM,
    PANEL_PROVIDER: data.PANEL_PROVIDER ?? 'sandbox',
    DNS_PROVIDER: data.DNS_PROVIDER ?? 'sandbox',
    PANEL_API_URL: data.PANEL_API_URL,
    PANEL_API_KEY: data.PANEL_API_KEY,
    PANEL_SERVER_HOST: data.PANEL_SERVER_HOST,
    PANEL_SERVER_IP: data.PANEL_SERVER_IP,
    PANEL_PUBLIC_URL: data.PANEL_PUBLIC_URL,
    PROXMOX_API_URL: data.PROXMOX_API_URL,
    PROXMOX_TOKEN_ID: data.PROXMOX_TOKEN_ID,
    PROXMOX_TOKEN_SECRET: data.PROXMOX_TOKEN_SECRET,
    PROXMOX_NODE: data.PROXMOX_NODE,
    PROXMOX_PUBLIC_CONSOLE_URL: data.PROXMOX_PUBLIC_CONSOLE_URL,
    CLOUDFLARE_API_TOKEN: data.CLOUDFLARE_API_TOKEN,
    CLOUDFLARE_ACCOUNT_ID: data.CLOUDFLARE_ACCOUNT_ID,
    WHM_HOST: data.WHM_HOST,
    WHM_USERNAME: data.WHM_USERNAME,
    WHM_API_TOKEN: data.WHM_API_TOKEN,
  }));

/**
 * Union schema - validates based on NODE_ENV
 */
export const configSchema = z.discriminatedUnion('NODE_ENV', [
  productionSchema,
  stagingSchema,
  developmentSchema,
]);

export type Config = z.infer<typeof configSchema>;