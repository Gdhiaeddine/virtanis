import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ForbiddenException,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from './session.js';

export const ROLES_KEY = 'roles';

/**
 * Decorator to specify allowed roles for a route or controller.
 * Usage: @Roles('super_admin', 'admin') or @Roles('customer')
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Guard that checks if the authenticated user has one of the required roles.
 * Must be used after AuthGuard (which sets request.user).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true; // No role restriction
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    const userRole = user.role ?? 'customer';
    const hasRole = requiredRoles.some(
      (role) => role === userRole || this.roleIncludes(role, userRole),
    );

    if (!hasRole) {
      throw new ForbiddenException(
        `Access denied. Required roles: ${requiredRoles.join(', ')}`,
      );
    }

    return true;
  }

  private roleIncludes(required: UserRole, userRole: UserRole): boolean {
    // Admin hierarchy: super_admin > admin > tech_support > billing > support_agent
    const hierarchy: Record<UserRole, UserRole[]> = {
      super_admin: ['super_admin', 'admin', 'tech_support', 'billing', 'support_agent'],
      admin: ['admin', 'tech_support', 'billing', 'support_agent'],
      tech_support: ['tech_support', 'support_agent'],
      billing: ['billing', 'support_agent'],
      support_agent: ['support_agent'],
      customer: [],
    };

    return hierarchy[required]?.includes(userRole) ?? false;
  }
}