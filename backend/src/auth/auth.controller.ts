import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
  Cookies,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { Request, Response } from 'express';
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
    @Body() body: { email?: string; password?: string; totpCode?: string } | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const userAgent = req.headers['user-agent'];
    const forwarded = req.headers['x-forwarded-for'];
    const ipAddress =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]?.trim()) ||
      req.ip ||
      '0.0.0.0';
    const { token, response } = await this.auth.login(body, { userAgent, ipAddress });
    if (token) {
      this.setSessionCookie(res, token);
    }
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
    // Don't set cookie - user must verify email first
    return response;
  }

  @Public()
  @Get('verify-email')
  async verifyEmail(@Query('token') token: string) {
    return this.auth.verifyEmail(token);
  }

  @Public()
  @Post('forgot-password')
  @Throttle({ short: { limit: 3, ttl: 3600000 } }) // 3 requests per hour
  async forgotPassword(@Body() body: { email?: string } | undefined) {
    const email = body?.email?.trim() ?? '';
    if (!email) {
      throw new BadRequestException('Email is required.');
    }
    return this.auth.requestPasswordReset(email);
  }

  @Public()
  @Post('reset-password')
  @Throttle({ short: { limit: 3, ttl: 3600000 } }) // 3 requests per hour
  async resetPassword(
    @Body() body: { token?: string; password?: string } | undefined,
  ) {
    const token = body?.token ?? '';
    const password = body?.password ?? '';
    if (!token || !password) {
      throw new BadRequestException('Token and new password are required.');
    }
    return this.auth.resetPassword(token, password);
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
  async logout(
    @Cookies(SESSION_COOKIE_NAME) token: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logout(token);
    const { name, maxAge: _maxAge, ...options } = getSessionCookieOptions();
    this.adapterHost.httpAdapter.clearCookie(res, name, options);
    return { ok: true };
  }

  private setSessionCookie(res: Response, token: string) {
    const { name, ...options } = getSessionCookieOptions();
    this.adapterHost.httpAdapter.setCookie(res, name, token, options);
  }
}
