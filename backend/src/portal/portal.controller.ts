import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Post,
} from '@nestjs/common';
import { Cookies } from '@nestjs/common';
import { requireSession, SESSION_COOKIE_NAME } from '../auth/session.js';
import { Roles } from '../auth/roles.guard.js';
import { PortalService } from './portal.service.js';

@Roles('customer')
@Controller('portal')
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  @Get()
  getSnapshot(@Cookies(SESSION_COOKIE_NAME) token?: string) {
    return this.portal.getSnapshot(requireSession(token));
  }

  @Post('action')
  @HttpCode(200)
  action(@Body() body: unknown, @Cookies(SESSION_COOKIE_NAME) token?: string) {
    const session = requireSession(token);
    if (body == null) {
      throw new HttpException('Invalid JSON payload', 400);
    }
    return this.portal.executeAction(
      session,
      body as Parameters<PortalService['executeAction']>[1],
    );
  }
}
