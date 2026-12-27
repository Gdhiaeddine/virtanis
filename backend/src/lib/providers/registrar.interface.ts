import type { DnsRecordType } from '../../portal/portal.types.js';
import { providerError, type ProviderErrorCode } from './provider-errors.js';

/** Result of a registrar availability check. */
export interface RegistrarAvailabilityResult {
  /** The fully qualified domain name that was checked. */
  domain: string;
  /** The TLD (e.g. ".dz", ".com"). */
  tld: string;
  /** True if available, false if taken, null if the registrar could not determine. */
  available: boolean | null;
  /** Human-readable status from the registrar. */
  status: 'available' | 'taken' | 'unknown' | 'unsupported' | 'manual_processing';
  /** Whether this TLD requires manual processing (e.g. .dz without API). */
  manualProcessing: boolean;
  /** Documents required for manual processing (e.g. .dz). */
  documentsRequired?: string[];
  /** Registrar-specific reference or raw response (sanitized). */
  registrarReference?: string | null;
  /** Error message if the check failed. */
  error?: string | null;
}

/** Result of a domain registration submission. */
export interface RegistrarRegistrationResult {
  /** True if the registration was accepted by the registrar. */
  accepted: boolean;
  /** Registrar-assigned domain ID/reference (external). */
  registrarDomainId: string | null;
  /** Domain expiration date as returned by the registrar. */
  expiresAt: Date | null;
  /** Nameservers configured at the registrar. */
  nameservers: string[];
  /** Raw registrar response (sanitized, secrets redacted). */
  registrarResponse: Record<string, unknown> | null;
  /** Error message if registration failed. */
  error: string | null;
  /** Whether the registration requires manual follow-up (e.g. .dz). */
  manualProcessing: boolean;
}

/** Result of retrieving domain information from a registrar. */
export interface RegistrarDomainInfo {
  registrarDomainId: string | null;
  domain: string;
  status: string; // registrar-specific status
  expiresAt: Date | null;
  nameservers: string[];
  autoRenew: boolean;
  transferLock: boolean;
  registrarResponse: Record<string, unknown> | null;
}

/** Capabilities advertised by a registrar adapter. */
export interface RegistrarCapabilities {
  checkAvailability: boolean;
  register: boolean;
  renew: boolean;
  transfer: boolean;
  cancel: boolean;
  getInfo: boolean;
  setNameservers: boolean;
  supportsManualProcessing: boolean;
}

/**
 * Registrar adapter interface.
 *
 * Every registrar (ENOM, Namecheap, local .dz registry API, manual process)
 * implements this interface. The domain registration service never calls a
 * registrar directly by index; it uses `RegistrarSelectionService` to pick an
 * eligible registrar explicitly by capability.
 */
export interface IRegistrar {
  readonly providerName: string;
  readonly isConfigured: boolean;
  readonly capabilities: RegistrarCapabilities;

  /** Check whether a domain is available at this registrar. */
  checkAvailability(providerId: number, domain: string): Promise<RegistrarAvailabilityResult>;

  /**
   * Submit a domain registration.
   * The caller must have already confirmed availability via checkAvailability.
   */
  register(providerId: number, input: {
    domain: string;
    years: number;
    registrantName: string;
    registrantEmail: string;
    registrantPhone: string;
    organization?: string;
    adminEmail?: string;
    techEmail?: string;
    nameservers?: string[];
    idempotencyKey?: string;
  }): Promise<RegistrarRegistrationResult>;

  /** Renew a domain for additional years. */
  renew(providerId: number, input: {
    registrarDomainId: string;
    domain: string;
    years: number;
  }): Promise<{ accepted: boolean; expiresAt: Date | null; error: string | null }>;

  /** Initiate a transfer-in (requires auth code from the customer). */
  transferIn(providerId: number, input: {
    domain: string;
    authCode: string;
    registrantName: string;
    registrantEmail: string;
  }): Promise<{ accepted: boolean; registrarDomainId: string | null; error: string | null }>;

  /** Initiate a transfer-out / cancellation where permitted. */
  cancel(providerId: number, input: {
    registrarDomainId: string;
    domain: string;
    reason: string;
  }): Promise<{ accepted: boolean; error: string | null }>;

  /** Retrieve current domain information from the registrar. */
  getInfo(providerId: number, registrarDomainId: string): Promise<RegistrarDomainInfo>;

  /** Set nameservers for a domain at the registrar. */
  setNameservers(providerId: number, input: {
    registrarDomainId: string;
    domain: string;
    nameservers: string[];
  }): Promise<{ accepted: boolean; error: string | null }>;
}

/**
 * Thrown when no eligible registrar is available for a requested capability.
 */
export class RegistrarUnavailableError extends Error {
  constructor(kind: string, capability: string) {
    super(`No configured, healthy registrar is available for ${kind} (capability: ${capability}).`);
    this.name = 'RegistrarUnavailableError';
  }
}
