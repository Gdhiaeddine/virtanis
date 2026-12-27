import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { CurrentUser } from '../auth/auth.guard.js';
import { isAdminRole, type SessionPayload } from '../auth/session.js';
import { canPerformAdminAction } from '../admin/admin.helpers.js';
import { DomainRegistrationService } from './domain-registration.service.js';
import { DomainsService } from './domains.service.js';
import {
  DomainRegistrationSchema,
  DomainRenewalSchema,
  DomainTransferInSchema,
  DomainTransferOutSchema,
  DomainCancellationSchema,
  DomainNameserverUpdateSchema,
  DomainContactsUpdateSchema,
  DomainAvailabilityCheckSchema,
} from './domain-registration.dto.js';
import type { Request } from 'express';
import { REGISTRAR } from '../lib/providers/registrars.module.js';
import { Inject } from '@nestjs/common';
import type { IRegistrar } from '../lib/providers/registrar.interface.js';
import {
  checkDnsPropagation,
  propagationGuidance,
} from '../lib/providers/dns-propagation.js';
import { DomainExpirationService } from './domain-expiration.service.js';

/**
 * Domain registration controller.
 *
 * Endpoints are RBAC-gated. Mutating actions (register, renew, cancel,
 * transfer) require step-up MFA where applicable.
 */
@Controller('domains')
export class DomainRegistrationController {
  constructor(
    private readonly registration: DomainRegistrationService,
    private readonly domains: DomainsService,
    @Inject(REGISTRAR) private readonly registrar: IRegistrar,
    private readonly expiration: DomainExpirationService,
  ) {}

  private requireActor(session: SessionPayload, action?: string): void {
    if (action && !canPerformAdminAction(session.role, action)) {
      throw new ForbiddenException(
        `Insufficient role permissions for ${action}.`,
      );
    }
  }

  private getIp(req?: Request): string {
    return (
      (req?.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ??
      req?.ip ??
      '0.0.0.0'
    );
  }

  @Post('register')
  @HttpCode(200)
  async register(
    @CurrentUser() session: SessionPayload,
    @Body() body: unknown,
    @Req() req?: Request,
  ) {
    const input = DomainRegistrationSchema.parse(body);
    this.requireActor(session, 'domain.register');
    return this.registration.register(session.userId, input, this.getIp(req));
  }

  @Post('renew')
  @HttpCode(200)
  async renew(
    @CurrentUser() session: SessionPayload,
    @Body() body: unknown,
    @Req() req?: Request,
  ) {
    const input = DomainRenewalSchema.parse(body);
    this.requireActor(session, 'domain.renew');
    return this.registration.renew(session.userId, input, this.getIp(req));
  }

  @Post('cancel')
  @HttpCode(200)
  async cancel(
    @CurrentUser() session: SessionPayload,
    @Body() body: unknown,
    @Req() req?: Request,
  ) {
    const input = DomainCancellationSchema.parse(body);
    this.requireActor(session, 'domain.cancel');
    return this.registration.cancel(session.userId, input, this.getIp(req));
  }

  @Post('transfer-in')
  @HttpCode(200)
  async transferIn(
    @CurrentUser() session: SessionPayload,
    @Body() body: unknown,
    @Req() req?: Request,
  ) {
    const input = DomainTransferInSchema.parse(body);
    this.requireActor(session, 'domain.transfer_in');
    return this.registration.transferIn(session.userId, input, this.getIp(req));
  }

  @Post('transfer-out')
  @HttpCode(200)
  async transferOut(
    @CurrentUser() session: SessionPayload,
    @Body() body: unknown,
    @Req() req?: Request,
  ) {
    const input = DomainTransferOutSchema.parse(body);
    this.requireActor(session, 'domain.transfer_out');
    return this.registration.transferOut(
      session.userId,
      input,
      this.getIp(req),
    );
  }

  @Post('nameservers')
  @HttpCode(200)
  async updateNameservers(
    @CurrentUser() session: SessionPayload,
    @Body() body: unknown,
    @Req() req?: Request,
  ) {
    const input = DomainNameserverUpdateSchema.parse(body);
    this.requireActor(session, 'domain.update_nameservers');
    return this.registration.updateNameservers(
      session.userId,
      input,
      this.getIp(req),
    );
  }

  @Post('contacts')
  @HttpCode(200)
  async updateContacts(
    @CurrentUser() session: SessionPayload,
    @Body() body: unknown,
    @Req() req?: Request,
  ) {
    const input = DomainContactsUpdateSchema.parse(body);
    this.requireActor(session, 'domain.update_contacts');
    return this.registration.updateContacts(
      session.userId,
      input,
      this.getIp(req),
    );
  }

  @Get('check')
  async checkAvailability(
    @Query() query: { domain?: string; excludeTlds?: string },
    @CurrentUser() session?: SessionPayload,
  ) {
    const input = DomainAvailabilityCheckSchema.parse({
      domain: query.domain,
      excludeTlds: query.excludeTlds ? query.excludeTlds.split(',') : [],
    });
    // Use registrar-confirmed check when a registrar is configured; otherwise
    // fall back to RDAP/DNS.
    const result = await this.domains.check(input.domain, '', {
      registrar: this.registrar,
    });
    return {
      domain: result.primary.domain,
      tld: result.primary.tld,
      priceDzd: result.primary.priceDzd,
      available: result.primary.available,
      status: result.primary.status,
      method: result.primary.method,
      verificationLevel: result.primary.verificationLevel,
      manualProcessing: result.primary.manualProcessing,
      documentsRequired: result.primary.documentsRequired,
    };
  }

  @Get('list')
  async listDomains(@CurrentUser() session: SessionPayload) {
    return this.registration.listDomains(session.userId);
  }

  @Get(':domainId')
  async getDomain(
    @CurrentUser() session: SessionPayload,
    @Param('domainId') domainId: string,
  ) {
    return this.registration.getDomain(session.userId, domainId);
  }

  // Admin-only: list all domains
  @Get('admin/all')
  async adminListAll(@CurrentUser() session: SessionPayload) {
    if (!isAdminRole(session.role)) {
      throw new ForbiddenException('Forbidden: Admin role required');
    }
    // Return all domains (admin view)
    const prisma = (this.registration as any).prisma;
    return prisma.orm.Domain.where({}).all();
  }

  // Admin-only: trigger domain expiration sweep
  @Post('admin/expiration-sweep')
  @HttpCode(200)
  async adminExpirationSweep(@CurrentUser() session: SessionPayload) {
    if (!isAdminRole(session.role)) {
      throw new ForbiddenException('Forbidden: Admin role required');
    }
    this.requireActor(session, 'domain.expiration_sweep');
    return this.expiration.sweepExpirationNotices();
  }

  // Admin-only: list domain expiration notices
  @Get('admin/expiration-notices')
  async adminExpirationNotices(@CurrentUser() session: SessionPayload) {
    if (!isAdminRole(session.role)) {
      throw new ForbiddenException('Forbidden: Admin role required');
    }
    this.requireActor(session, 'domain.expiration_notices');
    const prisma = (this.registration as any).prisma;
    return prisma.orm.DomainExpirationNotice.where({}).all();
  }

  // Customer: view expiration notices for a specific domain
  @Get(':domainId/expiration-notices')
  async getDomainExpirationNotices(
    @CurrentUser() session: SessionPayload,
    @Param('domainId') domainId: string,
  ) {
    return this.expiration.getDomainNotices(domainId, session.userId);
  }

  // Customer: check DNS propagation for a specific record
  @Get(':domainId/dns/propagation')
  async checkPropagation(
    @CurrentUser() session: SessionPayload,
    @Param('domainId') domainId: string,
    @Query()
    query: {
      type?: string;
      name?: string;
      value?: string;
    },
  ) {
    // Verify domain ownership
    const numericUserId = typeof session.userId === 'string' ? Number(session.userId) : session.userId;
    const numericDomainId = Number(domainId.replace('d_', '') || domainId);
    const domain = await this.registration.getDomain(numericUserId, domainId);
    if (!domain) {
      throw new NotFoundException('Domain not found');
    }

    const type = query.type || 'A';
    const name = query.name || '@';
    const value = query.value || '';

    const result = await checkDnsPropagation(
      `${domain.name}${domain.tld}`,
      type,
      name,
      value,
    );

    return {
      ...result,
      guidance: propagationGuidance(type, result.propagationPercent),
    };
  }

  // Customer: view DNS record history for a domain
  @Get(':domainId/dns/history')
  async getDnsHistory(
    @CurrentUser() session: SessionPayload,
    @Param('domainId') domainId: string,
    @Query()
    query: {
      limit?: string;
      offset?: string;
    },
  ) {
    const numericUserId = typeof session.userId === 'string' ? Number(session.userId) : session.userId;
    const numericDomainId = Number(domainId.replace('d_', '') || domainId);
    const domain = await this.registration.getDomain(numericUserId, domainId);
    if (!domain) {
      throw new NotFoundException('Domain not found');
    }

    const limit = Math.min(Math.max(query.limit ? parseInt(query.limit, 10) : 50, 1), 200);
    const offset = Math.max(query.offset ? parseInt(query.offset, 10) : 0, 0);

    const prisma = (this.registration as any).prisma;
    const all = await prisma.orm.DnsRecordHistory.where({
      domainId: numericDomainId,
    }).all();
    all.sort(
      (a: any, b: any) =>
        new Date(b.changedAt ?? 0).getTime() - new Date(a.changedAt ?? 0).getTime(),
    );
    const total = all.length;
    const history = all.slice(offset, offset + limit);

    return { history, total };
  }
}
