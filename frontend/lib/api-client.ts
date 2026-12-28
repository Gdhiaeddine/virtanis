/**
 * Typed API client using generated OpenAPI types.
 * Run `npm run generate:api` to update types from backend.
 */

import type { paths, operations, components } from '../src/types/api';
import type { HostingPlan, VpsPlan } from '@/app/data/hosting-plans';

export interface HostingCatalogResponse {
  plans: HostingPlan[];
  vpsPlans: VpsPlan[];
  notice: Record<'en' | 'fr', string>;
  source: 'database' | 'defaults';
}

export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

/**
 * Structured API error that preserves HTTP status and machine-readable codes
 * (for example `mfa_required` / `mfa_setup_required`).
 */
export class ApiError extends Error {
  status: number;
  code: string;
  data: Record<string, unknown>;

  constructor(status: number, body: Record<string, unknown>) {
    const code =
      typeof body.error === 'string'
        ? body.error
        : typeof body.code === 'string'
          ? body.code
          : `HTTP_${status}`;
    const message =
      typeof body.message === 'string' && body.message.length > 0
        ? body.message
        : code;
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = body;
  }
}

/**
 * Extract request/response types from an operation
 */
export type OperationRequest<Op extends keyof operations> = operations[Op] extends { requestBody: infer R } ? R : never;
export type OperationResponse<Op extends keyof operations, Status extends string = '200'> = Status extends keyof operations[Op]['responses']
  ? operations[Op]['responses'][Status] extends { content: { 'application/json': infer R } }
    ? R
    : Record<string, unknown>
  : never;

/**
 * Map operation IDs to their paths (generated from OpenAPI spec)
 * This is a runtime map - update when regenerating types
 * Note: Backend uses global prefix '/api' so all paths are prefixed
 */
const OPERATION_PATHS: Record<keyof operations, string> = {
  AdminController_getSnapshot: '/api/admin',
  AdminController_action: '/api/admin/action',
  ProvisionController_run: '/api/provision',
  PortalController_getSnapshot: '/api/portal',
  PortalController_action: '/api/portal/action',
  AuthController_login: '/api/auth/login',
  AuthController_register: '/api/auth/register',
  AuthController_me: '/api/auth/me',
  AuthController_logout: '/api/auth/logout',
  CheckoutController_submit: '/api/checkout',
  ContactController_submit: '/api/contact',
  CronController_lifecycle: '/api/cron/lifecycle',
  DashboardController_getDashboard: '/api/dashboard',
  DomainsController_check: '/api/domains/check',
  HealthController_live: '/api/health/live',
  HealthController_ready: '/api/health/ready',
  HealthController_startup: '/api/health/startup',
  HealthController_check: '/api/health',
  HealthController_ping: '/api/health/ping',
  StatusController_getStatus: '/api/status',
  TicketsController_create: '/api/tickets',
  WebhooksController_chargily: '/api/webhooks/chargily',
};

/**
 * Typed fetch wrapper
 */
async function apiFetch<Op extends keyof operations>(
  operationId: Op,
  options: {
    params?: operations[Op]['parameters']['query'];
    headers?: Partial<operations[Op]['parameters']['header']>;
    body?: OperationRequest<Op>;
    method: operations[Op] extends { get: unknown } ? 'GET'
      : operations[Op] extends { post: unknown } ? 'POST'
      : operations[Op] extends { put: unknown } ? 'PUT'
      : operations[Op] extends { patch: unknown } ? 'PATCH'
      : operations[Op] extends { delete: unknown } ? 'DELETE'
      : string;
  }
): Promise<OperationResponse<Op>> {
  const path = OPERATION_PATHS[operationId];
  if (!path) throw new Error(`Operation ${String(operationId)} not found in OPERATION_PATHS`);
  
  const url = new URL(path, API_BASE);
  
  if (options.params) {
    Object.entries(options.params).forEach(([key, value]) => {
      if (value !== undefined) url.searchParams.set(key, String(value));
    });
  }

  // Include CSRF token for state-changing requests (double-submit cookie pattern)
  const stateChangingMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
  let headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  
  if (stateChangingMethods.includes(options.method)) {
    // Read CSRF token from cookie (set by backend, non-HttpOnly)
    const csrfCookie = document.cookie
      .split('; ')
      .find(row => row.startsWith('virtanis_csrf_token='));
    if (csrfCookie) {
      headers['x-csrf-token'] = csrfCookie.split('=')[1];
    }
  }

  const response = await fetch(url.toString(), {
    method: options.method,
    headers,
    credentials: 'include', // Include cookies (virtanis_session)
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: response.statusText }));
    throw new ApiError(response.status, error as Record<string, unknown>);
  }

  return response.json();
}

/**
 * Un-typed request helper for endpoints not yet present in the generated
 * OpenAPI operation map (e.g. staff MFA enrollment endpoints).
 */
export async function apiRequest<T = Record<string, unknown>>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const stateChangingMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
  let headers: Record<string, string> = { 'Content-Type': 'application/json' };
  
  if (stateChangingMethods.includes(options.method ?? 'GET')) {
    const csrfCookie = document.cookie
      .split('; ')
      .find(row => row.startsWith('virtanis_csrf_token='));
    if (csrfCookie) {
      headers['x-csrf-token'] = csrfCookie.split('=')[1];
    }
  }

  const response = await fetch(new URL(path, API_BASE).toString(), {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: response.statusText }));
    throw new ApiError(response.status, error as Record<string, unknown>);
  }

  return response.json() as Promise<T>;
}

/**
 * Pre-typed API methods for common operations
 */
export const api = {
  // Auth
  login: (email: string, password: string, totpCode?: string) =>
    apiFetch('AuthController_login', {
      method: 'POST',
      body: { email, password, ...(totpCode ? { totpCode } : {}) } as OperationRequest<'AuthController_login'>,
    }) as Promise<OperationResponse<'AuthController_login'>>,

  register: (data: { email: string; password: string; username?: string; name?: string }) =>
    apiFetch('AuthController_register', {
      method: 'POST',
      body: data as OperationRequest<'AuthController_register'>,
    }) as Promise<OperationResponse<'AuthController_register', '201'>>,

  me: () =>
    apiFetch('AuthController_me', { method: 'GET' }) as Promise<OperationResponse<'AuthController_me'>>,

  logout: () =>
    apiFetch('AuthController_logout', { method: 'POST' }) as Promise<OperationResponse<'AuthController_logout'>>,

  // Staff MFA enrollment / step-up status
  mfa: {
    status: () =>
      apiRequest<{ mfaEnabled: boolean; mfaConfigured: boolean; pendingSetup: boolean }>(
        '/api/auth/mfa/status',
      ),
    setup: () =>
      apiRequest<{ secret: string; otpauthUrl: string }>('/api/auth/mfa/setup', {
        method: 'POST',
      }),
    enable: (code: string) =>
      apiRequest<{ ok: boolean; mfaEnabled: boolean; mfaConfigured: boolean }>(
        '/api/auth/mfa/enable',
        { method: 'POST', body: { code } },
      ),
    disable: (code: string) =>
      apiRequest<{ ok: boolean; mfaEnabled: boolean; mfaConfigured: boolean }>(
        '/api/auth/mfa/disable',
        { method: 'POST', body: { code } },
      ),
  },

  // Public hosting catalog (selling prices and resource limits from admin config)
  catalog: {
    hosting: () => apiRequest<HostingCatalogResponse>('/api/catalog/hosting'),
  },

  // Domains
  checkDomain: (domain: string, exclude?: string) =>
    apiFetch('DomainsController_check', {
      method: 'GET',
      params: { domain, exclude } as operations['DomainsController_check']['parameters']['query'],
    }) as Promise<OperationResponse<'DomainsController_check'>>,

  // Health
  ping: () =>
    apiFetch('HealthController_ping', { method: 'GET' }) as Promise<OperationResponse<'HealthController_ping'>>,

  health: () =>
    apiFetch('HealthController_check', { method: 'GET' }) as Promise<OperationResponse<'HealthController_check'>>,

  // Status
  status: () =>
    apiFetch('StatusController_getStatus', { method: 'GET' }) as Promise<OperationResponse<'StatusController_getStatus'>>,

  // Dashboard (requires auth)
  dashboard: () =>
    apiFetch('DashboardController_getDashboard', { method: 'GET' }) as Promise<OperationResponse<'DashboardController_getDashboard'>>,

  // Admin
  admin: {
    getSnapshot: () =>
      apiFetch('AdminController_getSnapshot', { method: 'GET' }) as Promise<AdminSnapshotResponse>,
    action: (payload: Record<string, unknown>) =>
      apiFetch('AdminController_action', {
        method: 'POST',
        body: payload as OperationRequest<'AdminController_action'>,
      }) as Promise<AdminActionResponse>,
  },

  // Portal
  portal: {
    getSnapshot: () =>
      apiFetch('PortalController_getSnapshot', { method: 'GET' }) as Promise<PortalSnapshotResponse>,
    getKnowledgeBase: () =>
      apiRequest<{
        articles: {
          id: string;
          category: string;
          title: string;
          summary: string;
          readTime: string;
          steps: string[];
          relatedIds: string[];
        }[];
        categories: string[];
      }>('/api/portal/knowledge-base'),
    action: (payload: Record<string, unknown>) =>
      apiFetch('PortalController_action', {
        method: 'POST',
        body: payload as OperationRequest<'PortalController_action'>,
      }) as Promise<PortalActionResponse>,
  },

  // Checkout
  checkout: (data: Record<string, unknown>) =>
    apiFetch('CheckoutController_submit', {
      method: 'POST',
      body: data as OperationRequest<'CheckoutController_submit'>,
    }) as Promise<OperationResponse<'CheckoutController_submit'>>,

  // Contact
  contact: {
    submit: (formData: FormData) =>
      apiFetch('ContactController_submit', {
        method: 'POST',
        // origin & referer are added automatically by the browser
        headers: { 'x-contact-form': 'virtanis-contact-form' } as Record<string, string>,
        body: formData as unknown as OperationRequest<'ContactController_submit'>,
      }) as Promise<OperationResponse<'ContactController_submit'>>,
  },

  // Tickets
  tickets: {
    create: (data: { subject: string; message: string }) =>
      apiFetch('TicketsController_create', {
        method: 'POST',
        body: data as OperationRequest<'TicketsController_create'>,
      }) as Promise<OperationResponse<'TicketsController_create', '201'>>,
  },

  // Provision
  provision: {
    run: (secret: string) =>
      apiFetch('ProvisionController_run', {
        method: 'POST',
        headers: { 'x-provision-secret': secret },
      }) as Promise<OperationResponse<'ProvisionController_run'>>,
  },

  // Cron
  cron: {
    lifecycle: (auth: string) =>
      apiFetch('CronController_lifecycle', {
        method: 'POST',
        headers: { authorization: auth },
      }) as Promise<OperationResponse<'CronController_lifecycle'>>,
  },

  // Webhooks
  webhooks: {
    chargily: (signature: string, body: unknown) =>
      apiFetch('WebhooksController_chargily', {
        method: 'POST',
        headers: { signature },
        body: body as OperationRequest<'WebhooksController_chargily'>,
      }) as Promise<OperationResponse<'WebhooksController_chargily'>>,
  },
};

/**
 * Type helpers for direct usage
 */
export type AuthLoginResponse = OperationResponse<'AuthController_login'>;
export type AuthRegisterResponse = OperationResponse<'AuthController_register', '201'>;
export type AuthMeResponse = OperationResponse<'AuthController_me'>;
export type DomainCheckResponse = Record<string, unknown>;
export type HealthCheckResponse = OperationResponse<'HealthController_check'>;
export type DashboardResponse = Record<string, unknown>;

// Admin
export type AdminSnapshotResponse = OperationResponse<'AdminController_getSnapshot'>;
export type AdminActionResponse = Record<string, unknown>;

// Portal
export type PortalSnapshotResponse = OperationResponse<'PortalController_getSnapshot'>;
export type PortalActionResponse = Record<string, unknown>;

// Checkout
export type CheckoutSubmitResponse = Record<string, unknown>;

// Contact
export type ContactSubmitResponse = Record<string, unknown>;

// Tickets
export type TicketCreateResponse = { ticket?: Record<string, unknown> } & Record<string, unknown>;

// Provision
export type ProvisionRunResponse = OperationResponse<'ProvisionController_run'>;

// Cron
export type CronLifecycleResponse = OperationResponse<'CronController_lifecycle'>;

// Status
export type StatusResponse = OperationResponse<'StatusController_getStatus'>;

// Webhooks
export type WebhookChargilyResponse = OperationResponse<'WebhooksController_chargily'>;