import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import { Cookies } from '@nestjs/common';
import type { Response } from 'express';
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

  @Get('knowledge-base')
  getKnowledgeBase(@Cookies(SESSION_COOKIE_NAME) token?: string) {
    requireSession(token);
    return this.portal.getKnowledgeBase();
  }

  @Get('hosting/:hostingId/phase4')
  getHostingPhase4(
    @Param('hostingId') hostingId: string,
    @Cookies(SESSION_COOKIE_NAME) token?: string,
  ) {
    return this.portal.getHostingPhase4(requireSession(token), hostingId);
  }

  /**
   * Consumes a one-time SSO ticket bound to the authenticated customer and
   * redirects to the provider-generated, allowlist-validated session URL.
   * Provider session URLs and API tokens never appear in JSON responses.
   */
  @Get('sso/:ticket')
  async ssoRedirect(
    @Param('ticket') ticket: string,
    @Cookies(SESSION_COOKIE_NAME) token: string | undefined,
    @Res() res: Response,
  ) {
    const session = requireSession(token);
    const target = await this.portal.consumeSsoTicket(session, ticket);
    return res.redirect(302, target);
  }
}
