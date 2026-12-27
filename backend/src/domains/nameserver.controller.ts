import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { CurrentUser } from '../auth/auth.guard.js';
import { isAdminRole, type SessionPayload } from '../auth/session.js';
import { canPerformAdminAction } from '../admin/admin.helpers.js';
import { NameserverService } from './nameserver.service.js';
import type { Request } from 'express';

/**
 * Nameserver controller.
 *
 * Admin-facing endpoints for configuring and verifying private
 * nameservers (ns1.virtanis.net, ns2.virtanis.net) at the registrar,
 * including glue record management and resolution verification.
 */
@Controller('admin/nameservers')
export class NameserverController {
  constructor(private readonly nameservers: NameserverService) {}

  private requireActor(session: SessionPayload, action: string): void {
    if (!isAdminRole(session.role)) {
      throw new ForbiddenException('Forbidden: Admin role required');
    }
    if (!canPerformAdminAction(session.role, action)) {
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

  @Get('status')
  async getNameserverStatus(@CurrentUser() session: SessionPayload) {
    this.requireActor(session, 'nameserver.verify');
    return this.nameservers.isNameserverSupported();
  }

  @Get('glue')
  async getGlueRecords(
    @CurrentUser() session: SessionPayload,
    @Query('registrarId') registrarId?: string,
  ) {
    this.requireActor(session, 'nameserver.verify');
    return this.nameservers.getGlueRecords(
      registrarId ? parseInt(registrarId, 10) : undefined,
    );
  }

  @Post('configure')
  @HttpCode(200)
  async configurePrivateNameservers(
    @CurrentUser() session: SessionPayload,
    @Body()
    body: {
      registrarId?: number;
      ipAddresses?: string[];
    } = {},
    @Req() req?: Request,
  ) {
    this.requireActor(session, 'nameserver.configure');
    return this.nameservers.configurePrivateNameservers(
      body.registrarId,
      body.ipAddresses,
    );
  }

  @Post('verify')
  @HttpCode(200)
  async verifyNameservers(
    @CurrentUser() session: SessionPayload,
    @Body()
    body: {
      nameservers?: string[];
    } = {},
  ) {
    this.requireActor(session, 'nameserver.verify');
    const nameservers = body.nameservers ?? [
      'ns1.virtanis.net',
      'ns2.virtanis.net',
    ];
    const resolution = await this.nameservers.verifyNameserverResolution(
      nameservers,
    );
    const redundancy = this.nameservers['checkNameserverRedundancy'](resolution);
    return { resolution, redundancy };
  }
}
