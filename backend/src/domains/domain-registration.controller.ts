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
import {
  DomainRegistrationSchema,
  DomainRenewalSchema,
  DomainTransferInSchema,
  DomainCancellationSchema,
  DomainNameserverUpdateSchema,
  DomainContactsUpdateSchema,
  DomainAvailabilityCheckSchema,
} from './domain-registration.dto.js';
import type { Request } from 'express';

/**
 * Domain registration controller.
 *
 * Endpoints are RBAC-gated. Mutating actions (register, renew, cancel,
 * transfer) require step-up MFA where applicable.
 */
@Controller('domains')
export class DomainRegistrationController {
  constructor(private readonly registration: DomainRegistrationService) {}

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
  ) {
    const input = DomainAvailabilityCheckSchema.parse({
      domain: query.domain,
      excludeTlds: query.excludeTlds ? query.excludeTlds.split(',') : [],
    });
    // Use the existing domain-check logic (RDAP + DNS fallback)
    const { checkSingleDomain } = await import('../lib/domain-check.js');
    const result = await checkSingleDomain(input.domain);
    return {
      domain: result.domain,
      tld: result.tld,
      priceDzd: result.priceDzd,
      available: result.available,
      status: result.status,
      method: result.method,
      verificationLevel: 'dns_or_rdap',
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
}
