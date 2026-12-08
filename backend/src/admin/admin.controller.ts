import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpException,
  Post,
} from '@nestjs/common';
import { Cookies } from '@nestjs/common';
import { requireSession } from '../auth/session.js';
import { isAdminRole, SESSION_COOKIE_NAME } from '../auth/session.js';
import { AdminService } from './admin.service.js';

@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get()
  getSnapshot(@Cookies(SESSION_COOKIE_NAME) token?: string) {
    const session = requireSession(token);
    if (!isAdminRole(session.role)) {
      throw new ForbiddenException('Forbidden: Staff role required');
    }
    return this.admin.getSnapshot(session);
  }

  @Post('action')
  @HttpCode(200)
  action(@Body() body: unknown, @Cookies(SESSION_COOKIE_NAME) token?: string) {
    const session = requireSession(token);
    if (!isAdminRole(session.role)) {
      throw new ForbiddenException('Forbidden');
    }
    if (body == null) {
      throw new HttpException('Invalid JSON payload', 400);
    }
    return this.admin.executeAction(
      session,
      body as Parameters<AdminService['executeAction']>[1],
    );  }
}
