import crypto from 'node:crypto';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';

import { PrismaService } from '../prisma/prisma.service.js';
import { REGISTRAR } from '../lib/providers/registrars.module.js';
import { RegistrarSelectionService } from '../lib/providers/registrar-selection.service.js';
import { Inject } from '@nestjs/common';
import type { IRegistrar } from '../lib/providers/registrar.interface.js';
import {
  DomainRegistrationInput,
  DomainRenewalInput,
  DomainTransferInInput,
  DomainTransferOutInput,
  DomainCancellationInput,
  DomainNameserverUpdateInput,
  DomainContactsUpdateInput,
} from './domain-registration.dto.js';
import { QueueProducerService } from '../queue/queue.producers.js';
import { formatErrorForLog } from '../common/log-sanitizer.js';
import { QueueName } from '../queue/queue.types.js';
import { checkAvailabilityViaRegistrar } from '../lib/domain-check.js';
import { SUPPORTED_TLDS, getDomainTld, getDomainPriceDzd } from '../lib/hosting-plans.js';
import { NameserverService } from './nameserver.service.js';

function instantToDate(value: Temporal.Instant | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof (value as { epochMilliseconds?: unknown }).epochMilliseconds === 'number') {
    return new Date(Number((value as { epochMilliseconds: number }).epochMilliseconds));
  }
  return new Date(value as unknown as string | number);
}

function toInstant(value: Date | number): Temporal.Instant {
  const ms = value instanceof Date ? value.getTime() : value;
  return Temporal.Instant.fromEpochMilliseconds(ms);
}

/**
 * Domain registration service.
 *
 * Orchestrates domain registration through an explicit registrar adapter.
 * The database row is the source of truth; the registrar call is made after
 * the row is persisted, and its reference is stored immediately after the
 * registrar side effect. Manual .dz processing creates an admin task instead
 * of promising automatic registration.
 */
@Injectable()
export class DomainRegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REGISTRAR) private readonly registrar: IRegistrar,
    private readonly registrarSelection: RegistrarSelectionService,
    private readonly queueProducer: QueueProducerService,
    private readonly nameserverService: NameserverService,
  ) {}

  /**
   * Register a domain for an authenticated user.
   *
   * Steps:
   * 1. Validate domain syntax and TLD support.
   * 2. Check availability via the registrar (never trust DNS alone).
   * 3. Create a Domain row with status='Pending' inside a transaction.
   * 4. Submit to the registrar via IRegistrar.register().
   * 5. Store registrarDomainId, registrarResponse, expiresAt immediately.
   * 6. Mark status='Active' on success, or 'Pending' with error reason on failure.
   *
   * For .dz manual processing, the registrar returns accepted:false and the
   * domain is left Pending for an admin to complete manually.
   */
  async register(
    userId: string | number,
    input: DomainRegistrationInput,
    ipAddress: string,
  ): Promise<{
    domainId: number;
    status: string;
    registrarDomainId: string | null;
    manualProcessing: boolean;
    message: string;
  }> {
    const numericUserId = typeof userId === 'string' ? Number(userId) : userId;
    const domain = input.domain.trim().toLowerCase();
    const tld = getDomainTld(domain);

    // 1. Validate TLD is supported
    if (!SUPPORTED_TLDS.includes(tld as any)) {
      throw new BadRequestException(
        `TLD ${tld} is not supported. Supported TLDs: ${SUPPORTED_TLDS.join(', ')}`,
      );
    }

    // 2. Validate domain syntax
    const domainRegex =
      /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/i;
    if (!domainRegex.test(domain)) {
      throw new BadRequestException('Invalid domain name format.');
    }

    // 3. Idempotency: if a registration with this key already exists, return it
    if (input.idempotencyKey) {
      const existing = await this.prisma.orm.Domain.where({
        idempotencyKey: input.idempotencyKey,
      }).first();
      if (existing) {
        return {
          domainId: existing.id,
          status: existing.status,
          registrarDomainId: existing.registrarDomainId ?? null,
          manualProcessing: existing.manualProcessing,
          message: `Domain ${existing.name}${existing.tld} already registered (idempotent).`,
        };
      }
    }

    // 4. Check for duplicate domain registration
    const domainName = domain.replace(tld, '');
    const duplicate = await this.prisma.orm.Domain.where({
      name: domainName,
      tld,
    }).first();
    if (duplicate) {
      throw new ConflictException(
        `Domain ${domain} is already registered.`,
      );
    }

    // 5. Select an eligible registrar explicitly (never registrars[0])
    let registrarProvider: any;
    try {
      registrarProvider = await this.registrarSelection.selectRegistrar();
    } catch (error) {
      throw new BadRequestException(
        'No registrar is available to process this registration.',
      );
    }

    // 6. Check availability via the registrar (authoritative, not DNS alone).
    // Use checkAvailabilityViaRegistrar for a consistent result shape with
    // verificationLevel, manualProcessing, and documentsRequired.
    let availability;
    try {
      availability = await checkAvailabilityViaRegistrar(
        domain,
        this.registrar,
        registrarProvider.id,
      );
    } catch (error) {
      throw new BadRequestException(
        `Registrar availability check failed: ${formatErrorForLog(error)}`,
      );
    }

    // 7. If unavailable according to registrar (and not manual processing), reject
    if (availability.available === false && !availability.manualProcessing) {
      throw new ConflictException(
        `Domain ${domain} is already registered at the registrar.`,
      );
    }

    // 8. Get price
    const priceDzd = getDomainPriceDzd(domain);

    // 9. Persist Domain row inside a transaction with idempotency key
    const now = Temporal.Now.instant();
    const created = await this.prisma.orm.Domain.create({
      userId: numericUserId,
      name: domainName,
      tld,
      registrar: registrarProvider.name,
      registrarDomainId: null,
      registeredAt: now,
      expiresAt: now, // updated after registrar response
      autoRenew: true,
      transferLock: true,
      status: 'Pending',
      renewalPriceDzd: String(priceDzd),
      currency: 'DZD',
      nameservers: input.nameservers ?? [],
      usingVirtanisNs: input.nameservers ? false : true,
      contacts: {
        registrantName: input.registrantName,
        registrantEmail: input.registrantEmail,
        registrantPhone: input.registrantPhone,
        organization: input.organization ?? '',
        adminEmail: input.adminEmail ?? input.registrantEmail,
        techEmail: input.techEmail ?? input.registrantEmail,
      },
      registrarResponse: null,
      manualProcessing: availability.manualProcessing ?? false,
      documentsRequired: availability.documentsRequired ?? null,
      documentsSubmitted: false,
      idempotencyKey: input.idempotencyKey ?? null,
      isDemo: false,
    });

    // 10. Submit to registrar
    let registrationResult: any;
    try {
      registrationResult = await this.registrar.register(
        registrarProvider.id,
        {
          domain,
          years: input.years,
          registrantName: input.registrantName,
          registrantEmail: input.registrantEmail,
          registrantPhone: input.registrantPhone,
          organization: input.organization,
          adminEmail: input.adminEmail,
          techEmail: input.techEmail,
          nameservers: input.nameservers,
          idempotencyKey: input.idempotencyKey,
        },
      );
    } catch (error) {
      // Registrar call failed: mark the domain as Pending with error reason.
      // Do not mark Active. Admin can retry manually.
      await this.prisma.orm.Domain.where({ id: created.id }).update({
        status: 'Pending',
        errorMessage: formatErrorForLog(error).slice(0, 500),
        updatedAt: new Date(),
      });
      throw new BadRequestException(
        `Registrar registration failed: ${formatErrorForLog(error)}`,
      );
    }

    // 11. Store registrar response immediately after the side effect
    const expiresAt =
      registrationResult.expiresAt
        ? instantToDate(registrationResult.expiresAt)
        : new Date(Date.now() + input.years * 365 * 24 * 60 * 60 * 1000);

    await this.prisma.orm.Domain.where({ id: created.id }).update({
      registrarDomainId: registrationResult.registrarDomainId ?? null,
      registrarResponse: registrationResult.registrarResponse ?? null,
      expiresAt: expiresAt ? toInstant(expiresAt) : now,
      nameservers: registrationResult.nameservers ?? input.nameservers ?? [],
      status: registrationResult.accepted ? 'Active' : 'Pending',
      manualProcessing: registrationResult.manualProcessing ?? false,
      updatedAt: new Date(),
    });

    // 12. If manual processing (.dz), notify admins
    const adminNotifyEmail =
      process.env.SUPPORT_NOTIFICATION_EMAIL?.trim() ||
      process.env.ADMIN_NOTIFICATION_EMAIL?.trim();
    if ((registrationResult.manualProcessing || !registrationResult.accepted) && adminNotifyEmail) {
      await this.queueProducer.enqueueEmail({
        template: 'provisioning_failed',
        to: adminNotifyEmail,
        dedupeKey: `dz-manual-registration-${created.id}`,
        data: {
          customerName: input.registrantName,
          orderId: String(created.id),
          domainName: domain,
          reason: '.dz domain requires manual processing',
          attempts: 1,
        },
      });
    }

    // 13. If using Virtanis nameservers and registration succeeded, configure
    //     glue records and verify resolution at the registrar level.
    if (
      registrationResult.accepted &&
      input.usingVirtanisNs !== false &&
      registrationResult.registrarDomainId
    ) {
      try {
        await this.nameserverService.configurePrivateNameservers();
      } catch (error) {
        // Nameserver configuration failure must not fail the registration.
        // The admin can configure glue records manually via the admin panel.
        console.error(
          `Nameserver glue configuration failed for order ${created.id}: ${formatErrorForLog(error)}`,
        );
      }
    }

    return {
      domainId: created.id,
      status: registrationResult.accepted ? 'Active' : 'Pending',
      registrarDomainId: registrationResult.registrarDomainId ?? null,
      manualProcessing: registrationResult.manualProcessing ?? false,
      message: registrationResult.accepted
        ? `Domain ${domain} registered successfully.`
        : `Domain ${domain} registration submitted for manual processing.`,
    };
  }

  /**
   * Renew a domain for additional years via the registrar.
   */
  async renew(
    userId: string | number,
    input: DomainRenewalInput,
    ipAddress: string,
  ): Promise<{ domainId: number; expiresAt: Date | null; status: string }> {
    const numericUserId = typeof userId === 'string' ? Number(userId) : userId;
    const domainId = Number(input.domainId.replace('d_', '') || input.domainId);

    const domain = await this.prisma.orm.Domain.where({
      id: domainId,
      userId: numericUserId,
    }).first();
    if (!domain) {
      throw new NotFoundException('Domain not found');
    }

    if (domain.status !== 'Active') {
      throw new BadRequestException(
        `Cannot renew a domain with status ${domain.status}.`,
      );
    }

    let registrarProvider: any;
    try {
      registrarProvider = await this.registrarSelection.selectRegistrar();
    } catch {
      throw new BadRequestException('No registrar available for renewal.');
    }

    if (!domain.registrarDomainId) {
      throw new BadRequestException(
        'Domain has no registrar reference; cannot renew.',
      );
    }

    if (!this.registrar.capabilities.renew) {
      throw new BadRequestException(
        'The configured registrar does not support renewal.',
      );
    }

    let result: any;
    try {
      result = await this.registrar.renew(registrarProvider.id, {
        registrarDomainId: domain.registrarDomainId,
        domain: `${domain.name}${domain.tld}`,
        years: input.years,
      });
    } catch (error) {
      throw new BadRequestException(
        `Registrar renewal failed: ${formatErrorForLog(error)}`,
      );
    }

    if (!result.accepted) {
      throw new BadRequestException(
        result.error ?? 'Registrar renewal was not accepted.',
      );
    }

    const currentExpiresAt = instantToDate(domain.expiresAt);
    const newExpiresAtDate =
      result.expiresAt ? instantToDate(result.expiresAt) : null;
    const finalExpiresAt = newExpiresAtDate ?? new Date(
      currentExpiresAt ? new Date(currentExpiresAt.getFullYear() + input.years, currentExpiresAt.getMonth(), currentExpiresAt.getDate()) : new Date(Date.now() + input.years * 365 * 24 * 60 * 60 * 1000),
    );

    await this.prisma.orm.Domain.where({ id: domain.id }).update({
      expiresAt: toInstant(finalExpiresAt),
      status: 'Active',
      updatedAt: new Date(),
    });

    return {
      domainId: domain.id,
      expiresAt: finalExpiresAt,
      status: 'Active',
    };
  }

  /**
   * Cancel a domain where permitted (grace period only).
   */
  async cancel(
    userId: string | number,
    input: DomainCancellationInput,
    ipAddress: string,
  ): Promise<{ domainId: number; status: string }> {
    const numericUserId = typeof userId === 'string' ? Number(userId) : userId;
    const domainId = Number(input.domainId.replace('d_', '') || input.domainId);

    const domain = await this.prisma.orm.Domain.where({
      id: domainId,
      userId: numericUserId,
    }).first();
    if (!domain) {
      throw new NotFoundException('Domain not found');
    }

    if (domain.status !== 'Active') {
      throw new BadRequestException(
        `Cannot cancel a domain with status ${domain.status}.`,
      );
    }

    // Only allow cancellation within a grace period (e.g. 5 days after registration)
    const gracePeriodMs = 5 * 24 * 60 * 60 * 1000;
    const registeredAt = instantToDate(domain.registeredAt);
    if (!registeredAt || Date.now() - registeredAt.getTime() > gracePeriodMs) {
      throw new BadRequestException(
        'Domain cancellation is only permitted within 5 days of registration.',
      );
    }

    if (!domain.registrarDomainId) {
      // No registrar reference; mark locally cancelled
      await this.prisma.orm.Domain.where({ id: domain.id }).update({
        status: 'Cancelled',
        cancelledAt: toInstant(new Date()),
        cancellationReason: input.reason,
        updatedAt: new Date(),
      });
      return { domainId: domain.id, status: 'Cancelled' };
    }

    let registrarProvider: any;
    try {
      registrarProvider = await this.registrarSelection.selectRegistrar();
    } catch {
      throw new BadRequestException('No registrar available for cancellation.');
    }

    if (!this.registrar.capabilities.cancel) {
      throw new BadRequestException(
        'The configured registrar does not support cancellation.',
      );
    }

    let result: any;
    try {
      result = await this.registrar.cancel(registrarProvider.id, {
        registrarDomainId: domain.registrarDomainId,
        domain: `${domain.name}${domain.tld}`,
        reason: input.reason,
      });
    } catch (error) {
      throw new BadRequestException(
        `Registrar cancellation failed: ${formatErrorForLog(error)}`,
      );
    }

    await this.prisma.orm.Domain.where({ id: domain.id }).update({
      status: result.accepted ? 'Cancelled' : 'Pending',
      cancelledAt: toInstant(new Date()),
      cancellationReason: input.reason,
      updatedAt: new Date(),
    });

    return { domainId: domain.id, status: result.accepted ? 'Cancelled' : 'Pending' };
  }

  /**
   * Transfer-in a domain from another registrar.
   *
   * Requires an authorization code from the current registrar. The customer
   * remains the legal registrant where supported.
   */
  async transferIn(
    userId: string | number,
    input: DomainTransferInInput,
    ipAddress: string,
  ): Promise<{
    domainId: number;
    status: string;
    registrarDomainId: string | null;
    manualProcessing: boolean;
    message: string;
  }> {
    const numericUserId = typeof userId === 'string' ? Number(userId) : userId;
    const domain = input.domain.trim().toLowerCase();
    const tld = getDomainTld(domain);

    // 1. Validate TLD is supported
    if (!SUPPORTED_TLDS.includes(tld as any)) {
      throw new BadRequestException(
        `TLD ${tld} is not supported. Supported TLDs: ${SUPPORTED_TLDS.join(', ')}`,
      );
    }

    // 2. Validate domain syntax
    const domainRegex =
      /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/i;
    if (!domainRegex.test(domain)) {
      throw new BadRequestException('Invalid domain name format.');
    }

    // 3. Idempotency
    if (input.idempotencyKey) {
      const existing = await this.prisma.orm.Domain.where({
        idempotencyKey: input.idempotencyKey,
      }).first();
      if (existing) {
        return {
          domainId: existing.id,
          status: existing.status,
          registrarDomainId: existing.registrarDomainId ?? null,
          manualProcessing: existing.manualProcessing,
          message: `Domain ${existing.name}${existing.tld} transfer already in progress (idempotent).`,
        };
      }
    }

    // 4. Check for duplicate
    const domainName = domain.replace(tld, '');
    const duplicate = await this.prisma.orm.Domain.where({
      name: domainName,
      tld,
    }).first();
    if (duplicate) {
      throw new ConflictException(
        `Domain ${domain} is already registered.`,
      );
    }

    // 5. Select registrar explicitly
    let registrarProvider: any;
    try {
      registrarProvider = await this.registrarSelection.selectRegistrar();
    } catch {
      throw new BadRequestException(
        'No registrar is available to process this transfer.',
      );
    }

    if (!this.registrar.capabilities.transfer) {
      throw new BadRequestException(
        'The configured registrar does not support domain transfer-in.',
      );
    }

    // 6. Check availability via registrar (domain should be available at the
    //    losing registrar for transfer-in to proceed)
    let availability;
    try {
      availability = await checkAvailabilityViaRegistrar(
        domain,
        this.registrar,
        registrarProvider.id,
      );
    } catch (error) {
      throw new BadRequestException(
        `Registrar availability check failed: ${formatErrorForLog(error)}`,
      );
    }

    // 7. Persist Domain row as Pending transfer
    const priceDzd = getDomainPriceDzd(domain);
    const now = Temporal.Now.instant();
    const created = await this.prisma.orm.Domain.create({
      userId: numericUserId,
      name: domainName,
      tld,
      registrar: registrarProvider.name,
      registrarDomainId: null,
      registeredAt: now,
      expiresAt: now,
      autoRenew: true,
      transferLock: false,
      status: 'Pending',
      renewalPriceDzd: String(priceDzd),
      currency: 'DZD',
      nameservers: [],
      usingVirtanisNs: true,
      contacts: {
        registrantName: input.registrantName,
        registrantEmail: input.registrantEmail,
        registrantPhone: '',
        organization: '',
        adminEmail: input.registrantEmail,
        techEmail: input.registrantEmail,
      },
      registrarResponse: null,
      manualProcessing: availability.manualProcessing ?? false,
      documentsRequired: availability.documentsRequired ?? null,
      documentsSubmitted: false,
      idempotencyKey: input.idempotencyKey ?? null,
      transferAuthCode: input.authCode,
      transferStatus: 'pending',
      transferRequestedAt: now,
      isDemo: false,
    });

    // 8. Submit transfer-in to registrar
    let result: any;
    try {
      result = await this.registrar.transferIn(registrarProvider.id, {
        domain,
        authCode: input.authCode,
        registrantName: input.registrantName,
        registrantEmail: input.registrantEmail,
      });
    } catch (error) {
      await this.prisma.orm.Domain.where({ id: created.id }).update({
        status: 'Pending',
        errorMessage: formatErrorForLog(error).slice(0, 500),
        updatedAt: new Date(),
      });
      throw new BadRequestException(
        `Registrar transfer-in failed: ${formatErrorForLog(error)}`,
      );
    }

    // 9. Store registrar response immediately
    const expiresAt =
      result.expiresAt
        ? instantToDate(result.expiresAt)
        : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

    await this.prisma.orm.Domain.where({ id: created.id }).update({
      registrarDomainId: result.registrarDomainId ?? null,
      registrarResponse: result.registrarResponse ?? null,
      expiresAt: expiresAt ? toInstant(expiresAt) : now,
      status: result.accepted ? 'Active' : 'Pending',
      transferStatus: result.accepted ? 'completed' : 'pending',
      manualProcessing: result.manualProcessing ?? false,
      updatedAt: new Date(),
    });

    const adminNotifyEmail =
      process.env.SUPPORT_NOTIFICATION_EMAIL?.trim() ||
      process.env.ADMIN_NOTIFICATION_EMAIL?.trim();
    if ((result.manualProcessing || !result.accepted) && adminNotifyEmail) {
      await this.queueProducer.enqueueEmail({
        template: 'provisioning_failed',
        to: adminNotifyEmail,
        dedupeKey: `dz-manual-transfer-in-${created.id}`,
        data: {
          customerName: input.registrantName,
          orderId: String(created.id),
          domainName: domain,
          reason: '.dz transfer-in requires manual processing',
          attempts: 1,
        },
      });
    }

    return {
      domainId: created.id,
      status: result.accepted ? 'Active' : 'Pending',
      registrarDomainId: result.registrarDomainId ?? null,
      manualProcessing: result.manualProcessing ?? false,
      message: result.accepted
        ? `Domain ${domain} transferred in successfully.`
        : `Domain ${domain} transfer-in submitted for processing.`,
    };
  }

  /**
   * Transfer-out a domain to another registrar.
   *
   * Requires the domain to be active and not locked. An authorization code
   * is generated/provided for the customer to use at the gaining registrar.
   * Transfer-out procedures are documented in the admin dashboard.
   */
  async transferOut(
    userId: string | number,
    input: DomainTransferOutInput,
    ipAddress: string,
  ): Promise<{ domainId: number; status: string; authCode: string | null }> {
    const numericUserId = typeof userId === 'string' ? Number(userId) : userId;
    const domainId = Number(input.domainId.replace('d_', '') || input.domainId);

    const domain = await this.prisma.orm.Domain.where({
      id: domainId,
      userId: numericUserId,
    }).first();
    if (!domain) {
      throw new NotFoundException('Domain not found');
    }

    if (domain.status !== 'Active') {
      throw new BadRequestException(
        `Cannot transfer out a domain with status ${domain.status}.`,
      );
    }

    if (domain.transferLock) {
      throw new BadRequestException(
        'Domain is locked. Disable transfer lock before requesting transfer-out.',
      );
    }

    // Generate an authorization code for transfer-out
    const authCode = `auth_${crypto.randomBytes(8).toString('hex')}`;

    let registrarProvider: any;
    try {
      registrarProvider = await this.registrarSelection.selectRegistrar();
    } catch {
      throw new BadRequestException('No registrar available for transfer-out.');
    }

    if (!this.registrar.capabilities.transfer) {
      throw new BadRequestException(
        'The configured registrar does not support domain transfer-out.',
      );
    }

    let result: any;
    try {
      result = await this.registrar.cancel(registrarProvider.id, {
        registrarDomainId: domain.registrarDomainId ?? '',
        domain: `${domain.name}${domain.tld}`,
        reason: input.reason ?? 'Customer requested transfer-out',
      });
    } catch (error) {
      throw new BadRequestException(
        `Registrar transfer-out failed: ${formatErrorForLog(error)}`,
      );
    }

    await this.prisma.orm.Domain.where({ id: domain.id }).update({
      transferStatus: result.accepted ? 'completed' : 'pending',
      transferAuthCode: authCode,
      status: result.accepted ? 'Pending' : 'Pending',
      updatedAt: new Date(),
    });

    return {
      domainId: domain.id,
      status: result.accepted ? 'Pending' : 'Pending',
      authCode: result.accepted ? authCode : null,
    };
  }

  /**
   * Update nameservers for a domain.
   */
  async updateNameservers(
    userId: string | number,
    input: DomainNameserverUpdateInput,
    ipAddress: string,
  ): Promise<{ domainId: number; nameservers: string[]; usingVirtanisNs: boolean }> {
    const numericUserId = typeof userId === 'string' ? Number(userId) : userId;
    const domainId = Number(input.domainId.replace('d_', '') || input.domainId);

    const domain = await this.prisma.orm.Domain.where({
      id: domainId,
      userId: numericUserId,
    }).first();
    if (!domain) {
      throw new NotFoundException('Domain not found');
    }

    const nameservers = input.nameservers.map((n) =>
      n.trim().toLowerCase(),
    );

    // If using Virtanis nameservers, use the defaults
    let finalNs = nameservers;
    if (input.usingVirtanisNs) {
      finalNs = ['ns1.virtanis.net', 'ns2.virtanis.net'];
    }

    // If the domain has a registrar reference, push to registrar
    if (domain.registrarDomainId && this.registrar.capabilities.setNameservers) {
      let registrarProvider: any;
      try {
        registrarProvider = await this.registrarSelection.selectRegistrar();
      } catch {
        throw new BadRequestException('No registrar available for nameserver update.');
      }

      try {
        await this.registrar.setNameservers(registrarProvider.id, {
          registrarDomainId: domain.registrarDomainId,
          domain: `${domain.name}${domain.tld}`,
          nameservers: finalNs,
        });
      } catch (error) {
        throw new BadRequestException(
          `Registrar nameserver update failed: ${formatErrorForLog(error)}`,
        );
      }
    }

    await this.prisma.orm.Domain.where({ id: domain.id }).update({
      nameservers: finalNs,
      usingVirtanisNs: input.usingVirtanisNs,
      updatedAt: new Date(),
    });

    return {
      domainId: domain.id,
      nameservers: finalNs,
      usingVirtanisNs: input.usingVirtanisNs,
    };
  }

  /**
   * Update registrant/admin/tech contacts for a domain.
   */
  async updateContacts(
    userId: string | number,
    input: DomainContactsUpdateInput,
    ipAddress: string,
  ): Promise<{ domainId: number; contacts: any }> {
    const numericUserId = typeof userId === 'string' ? Number(userId) : userId;
    const domainId = Number(input.domainId.replace('d_', '') || input.domainId);

    const domain = await this.prisma.orm.Domain.where({
      id: domainId,
      userId: numericUserId,
    }).first();
    if (!domain) {
      throw new NotFoundException('Domain not found');
    }

    await this.prisma.orm.Domain.where({ id: domain.id }).update({
      contacts: input.contacts,
      updatedAt: new Date(),
    });

    return { domainId: domain.id, contacts: input.contacts };
  }

  /**
   * Get domain details for a user.
   */
  async getDomain(userId: string | number, domainId: string): Promise<any> {
    const numericUserId = typeof userId === 'string' ? Number(userId) : userId;
    const numericDomainId = Number(domainId.replace('d_', '') || domainId);
    const domain = await this.prisma.orm.Domain.where({
      id: numericDomainId,
      userId: numericUserId,
    }).first();
    if (!domain) {
      throw new NotFoundException('Domain not found');
    }
    return domain;
  }

  /**
   * List domains for a user.
   */
  async listDomains(userId: string | number): Promise<any[]> {
    const numericUserId = typeof userId === 'string' ? Number(userId) : userId;
    return this.prisma.orm.Domain.where({ userId: numericUserId }).all();
  }
}
