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
import { SESSION_COOKIE_NAME, getSessionCookieOptions } from './session.js';
import { AuthService } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly adapterHost: HttpAdapterHost,
  ) {}

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: { email?: string; password?: string } | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { token, response } = await this.auth.login(body);
    this.setSessionCookie(res, token);
    return response;
  }

  @Post('register')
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

  @Get('me')
  me(@Cookies(SESSION_COOKIE_NAME) token?: string) {
    return this.auth.me(token);
  }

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
