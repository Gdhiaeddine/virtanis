import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Res,
  Cookies,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { SESSION_COOKIE_NAME, getSessionCookieOptions } from './session.js';
import { AuthService } from './auth.service.js';
import { Public } from './public.decorator.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly adapterHost: HttpAdapterHost,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({ short: { limit: 5, ttl: 60000 } }) // 5 requests per minute
  async login(
    @Body() body: { email?: string; password?: string } | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { token, response } = await this.auth.login(body);
    this.setSessionCookie(res, token);
    return response;
  }

  @Public()
  @Post('register')
  @Throttle({ short: { limit: 3, ttl: 3600000 } }) // 3 requests per hour
  async register(
    @Body()
    body:
      | { fullName?: string; email?: string; phone?: string; password?: string }
      | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { token, response } = await this.auth.register(body);
    this.setSessionCookie(res, token);
    return response;
  }

  // The session probe answers anonymous visitors too: `{ user: null }`.
  @Public()
  @Get('me')
  me(@Cookies(SESSION_COOKIE_NAME) token?: string) {
    return this.auth.me(token);
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    this.adapterHost.httpAdapter.clearCookie(res, SESSION_COOKIE_NAME, {
      path: '/',
    });
    return { ok: true };
  }

  private setSessionCookie(res: Response, token: string) {
    const { name, ...options } = getSessionCookieOptions();
    this.adapterHost.httpAdapter.setCookie(res, name, token, options);
  }
}
