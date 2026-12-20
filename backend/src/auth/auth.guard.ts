import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Temporal } from 'temporal-polyfill';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  isAdminRole,
  verifySessionToken,
  type SessionPayload,
} from './session.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';

/**
 * Authentication guard that validates the session cookie and verifies
 * server-side session state. Attaches the verified session payload to
 * `request.user`. Skips authentication for routes marked with @Public().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const token = request.cookies?.virtanis_session;

    const session = verifySessionToken(token);
    if (!session) {
      throw new UnauthorizedException('Unauthorized');
    }
    // Every session token issued by login carries a server-side session id.
    // Reject session-less signed tokens so revocation, expiry, and account
    // state checks can never be bypassed.
    if (!session.sessionId) {
      throw new UnauthorizedException('Unauthorized');
    }

    const now = Temporal.Now.instant();

    if (isAdminRole(session.role)) {
      const dbSession = await this.prisma.orm.StaffSession.where({
        id: session.sessionId,
      }).first();
      if (!dbSession) {
        throw new UnauthorizedException('Session has been revoked');
      }
      if (dbSession.staffId !== Number(session.userId)) {
        throw new UnauthorizedException('Session has been revoked');
      }
      if (dbSession.expiresAt && Temporal.Instant.compare(now, dbSession.expiresAt) >= 0) {
        await this.prisma.orm.StaffSession.where({ id: dbSession.id }).delete().catch(() => {});
        throw new UnauthorizedException('Session has expired');
      }
      const dbStaff = await this.prisma.orm.StaffMember.where({
        id: dbSession.staffId,
      }).first();
      if (!dbStaff || dbStaff.status !== 'Active' || dbStaff.deletedAt) {
        throw new UnauthorizedException('Account is inactive');
      }
      // Never trust a stale role baked into the token: authorization must
      // reflect the staff member's current role in the database.
      const currentRole = dbStaff.role as SessionPayload['role'];
      if (!isAdminRole(currentRole)) {
        throw new UnauthorizedException('Account is not authorized');
      }
      session.role = currentRole;
      session.email = dbStaff.email;
    } else {
      const dbSession = await this.prisma.orm.UserSession.where({
        id: session.sessionId,
      }).first();
      if (!dbSession) {
        throw new UnauthorizedException('Session has been revoked');
      }
      if (dbSession.expiresAt && Temporal.Instant.compare(now, dbSession.expiresAt) >= 0) {
        await this.prisma.orm.UserSession.where({ id: dbSession.id }).delete().catch(() => {});
        throw new UnauthorizedException('Session has expired');
      }
      const dbUser = await this.prisma.orm.User.where({ id: dbSession.userId }).first();
      if (!dbUser || dbUser.deletedAt) {
        throw new UnauthorizedException('Account is inactive');
      }
      // Customer tokens carry the user's uuid (not the numeric primary key).
      if (dbUser.uuid !== session.userId) {
        throw new UnauthorizedException('Session has been revoked');
      }
    }

    request.user = session;
    return true;
  }
}

/**
 * Decorator to extract the current authenticated user from the request.
 * Usage: @CurrentUser() user: SessionPayload
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SessionPayload => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
