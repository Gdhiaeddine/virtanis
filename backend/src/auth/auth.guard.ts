import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { verifySessionToken, type SessionPayload } from './session.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';

/**
 * Authentication guard that validates the session cookie.
 * Attaches the verified session payload to `request.user`.
 * Skips authentication for routes marked with @Public().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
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