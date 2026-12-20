import crypto from 'node:crypto';
import {
  Body,
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  HttpException,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { Cookies } from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';
import { canPerformAdminAction } from '../admin/admin.helpers.js';
import { Public } from '../auth/public.decorator.js';
import {
  SESSION_COOKIE_NAME,
  isAdminRole,
  verifySessionToken,
  type SessionPayload,
  type UserRole,
} from '../auth/session.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProvisionService } from './provision.service.js';

function secretsMatch(provided: string | undefined, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

@Public()
@Controller('provision')
export class ProvisionController {
  constructor(
    private readonly provision: ProvisionService,
    private readonly prisma: PrismaService,
  ) {}

  @Post()
  @HttpCode(200)
  async run(
    @Body() body: Record<string, unknown> | undefined,
    @Headers('x-provision-secret') authHeader?: string,
    @Cookies(SESSION_COOKIE_NAME) token?: string,
  ) {
    const internalSecret = process.env.PROVISION_INTERNAL_SECRET?.trim();
    const hasValidInternalSecret = secretsMatch(authHeader?.trim(), internalSecret);

    let session: SessionPayload | null = null;
    if (!hasValidInternalSecret) {
      session = verifySessionToken(token);
      if (!session) {
        throw new UnauthorizedException('Unauthorized');
      }
      if (!isAdminRole(session.role)) {
        throw new ForbiddenException('Forbidden');
      }
      const staffRole = await this.assertActiveStaffSession(session);
      // Provisioning runs provider operations against an order, so the fresh
      // database role must permit the equivalent admin action.
      if (!canPerformAdminAction(staffRole, 'order.retryProvision')) {
        throw new ForbiddenException(
          'Insufficient role permissions for this operation.',
        );
      }
      session.role = staffRole;
    }

    if (body == null) {
      throw new HttpException('Invalid JSON payload', 400);
    }

    return this.provision.run(
      body as Parameters<ProvisionService['run']>[0],
      session,
    );
  }

  private async assertActiveStaffSession(session: SessionPayload): Promise<UserRole> {
    if (!session.sessionId) {
      throw new UnauthorizedException('Session has been revoked');
    }

    const dbSession = await this.prisma.orm.StaffSession.where({
      id: session.sessionId,
    }).first();
    if (!dbSession || dbSession.staffId !== Number(session.userId)) {
      throw new UnauthorizedException('Session has been revoked');
    }

    const now = Temporal.Now.instant();
    if (dbSession.expiresAt && Temporal.Instant.compare(now, dbSession.expiresAt) >= 0) {
      await this.prisma.orm.StaffSession.where({ id: dbSession.id })
        .delete()
        .catch(() => {});
      throw new UnauthorizedException('Session has expired');
    }

    const staff = await this.prisma.orm.StaffMember.where({
      id: dbSession.staffId,
    }).first();
    if (!staff || staff.status !== 'Active' || staff.deletedAt) {
      throw new UnauthorizedException('Account is inactive');
    }
    const staffRole = staff.role as UserRole;
    if (!isAdminRole(staffRole)) {
      throw new ForbiddenException('Forbidden');
    }
    return staffRole;
  }
}
