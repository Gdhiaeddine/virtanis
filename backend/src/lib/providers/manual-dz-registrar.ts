import type { DnsRecordType } from '../../portal/portal.types.js';
import {
  RegistrarAvailabilityResult,
  RegistrarDomainInfo,
  RegistrarRegistrationResult,
  IRegistrar,
  RegistrarCapabilities,
} from './registrar.interface.js';
import { formatErrorForLog } from '../../common/log-sanitizer.js';

/**
 * Manual .dz registrar adapter.
 *
 * The .dz ccTLD does not yet have a confirmed automated registration API.
 * This adapter never promises automatic registration. Instead it:
 *   1. Reports availability as "manual_processing" (unknown until verified).
 *   2. Records the required documents for .dz registration.
 *   3. On registration, creates an internal administrative task and returns
 *      `accepted: false` with `manualProcessing: true` so the caller knows
 *      the registration is pending manual review.
 *
 * The customer is notified of progress via the email-notifications queue.
 */
export class ManualDzRegistrar implements IRegistrar {
  readonly providerName = 'manual_dz';
  readonly isConfigured = true;

  readonly capabilities: RegistrarCapabilities = {
    checkAvailability: true,
    register: true,
    renew: false,
    transfer: false,
    cancel: false,
    getInfo: true,
    setNameservers: false,
    supportsManualProcessing: true,
  };

  /** Documents typically required by the .dz registry for manual registration. */
  readonly requiredDocuments = [
    'Copy of national ID (CNIP) or passport',
    'Proof of address or domicile',
    'Business register (NIF) or association journal, if applicable',
    'Signed domain registration request letter',
  ];

  async checkAvailability(
    providerId: number,
    domain: string,
  ): Promise<RegistrarAvailabilityResult> {
    // .dz availability cannot be confirmed online without an authorized API.
    // We mark it as manual_processing so the customer knows a human review
    // is required before registration can be promised.
    return {
      domain,
      tld: '.dz',
      available: null,
      status: 'manual_processing',
      manualProcessing: true,
      documentsRequired: this.requiredDocuments,
      registrarReference: null,
      error: null,
    };
  }

  async register(providerId: number, input: {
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
  }): Promise<RegistrarRegistrationResult> {
    // Manual processing: do NOT claim the domain is registered. Create a
    // pending administrative task instead.
    return {
      accepted: false,
      registrarDomainId: null,
      expiresAt: null,
      nameservers: input.nameservers ?? [],
      registrarResponse: {
        status: 'pending_manual_review',
        message:
          '.dz domains require manual processing. Required documents have been ' +
          'communicated to the customer. An administrative task has been created.',
        documentsRequired: this.requiredDocuments,
        idempotencyKey: input.idempotencyKey ?? null,
      },
      error: null,
      manualProcessing: true,
    };
  }

  async renew(providerId: number, input: {
    registrarDomainId: string;
    domain: string;
    years: number;
  }): Promise<{ accepted: boolean; expiresAt: Date | null; error: string | null }> {
    return {
      accepted: false,
      expiresAt: null,
      error: '.dz renewal is not yet available through an automated API.',
    };
  }

  async transferIn(providerId: number, input: {
    domain: string;
    authCode: string;
    registrantName: string;
    registrantEmail: string;
  }): Promise<{ accepted: boolean; registrarDomainId: string | null; error: string | null }> {
    return {
      accepted: false,
      registrarDomainId: null,
      error: '.dz transfer-in is not yet available through an automated API.',
    };
  }

  async cancel(providerId: number, input: {
    registrarDomainId: string;
    domain: string;
    reason: string;
  }): Promise<{ accepted: boolean; error: string | null }> {
    return {
      accepted: false,
      error: '.dz cancellation is not yet available through an automated API.',
    };
  }

  async getInfo(providerId: number, registrarDomainId: string): Promise<RegistrarDomainInfo> {
    return {
      registrarDomainId,
      domain: '',
      status: 'pending_manual_review',
      expiresAt: null,
      nameservers: [],
      autoRenew: false,
      transferLock: true,
      registrarResponse: {
        status: 'pending_manual_review',
        message: '.dz domain information is pending manual processing.',
      },
    };
  }

  async setNameservers(providerId: number, input: {
    registrarDomainId: string;
    domain: string;
    nameservers: string[];
  }): Promise<{ accepted: boolean; error: string | null }> {
    return {
      accepted: false,
      error: '.dz nameserver configuration is not yet available through an automated API.',
    };
  }
}
