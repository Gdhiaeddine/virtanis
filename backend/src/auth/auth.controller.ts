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
import {
  LoginDto,
  RegisterDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  MfaCodeDto,
} from './auth.dto.js';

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
    @Body() body: LoginDto,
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
    @Body() body: RegisterDto,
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
  async forgotPassword(@Body() body: ForgotPasswordDto) {
    return this.auth.requestPasswordReset(body.email);
  }

  @Public()
  @Post('reset-password')
  @Throttle({ short: { limit: 3, ttl: 3600000 } }) // 3 requests per hour
  async resetPassword(@Body() body: ResetPasswordDto) {
    return this.auth.resetPassword(body.token, body.password);
  }

  // The session probe answers anonymous visitors too: `{ user: null }`.
  @Public()
  @Get('me')
  me(@Cookies(SESSION_COOKIE_NAME) token?: string) {
    return this.auth.me(token);
  }

  @Public()
  @Post('mfa/setup')
  @HttpCode(200)
  @Throttle({ short: { limit: 10, ttl: 3600000 } }) // 10 setup attempts per hour
  staffMfaSetup(
    @Cookies(SESSION_COOKIE_NAME) token?: string,
    @Req() req?: Request,
  ) {
    const ipAddress =
      (req?.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ??
      req?.ip ??
      '0.0.0.0';
    return this.auth.staffMfaSetup(token, ipAddress);
  }

  @Public()
  @Post('mfa/enable')
  @HttpCode(200)
  @Throttle({ short: { limit: 10, ttl: 3600000 } }) // 10 enable attempts per hour
  staffMfaEnable(
    @Body() body: MfaCodeDto,
    @Cookies(SESSION_COOKIE_NAME) token?: string,
    @Req() req?: Request,
  ) {
    const ipAddress =
      (req?.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ??
      req?.ip ??
      '0.0.0.0';
    return this.auth.staffMfaEnable(token, body.code, ipAddress);
  }

  @Public()
  @Post('mfa/disable')
  @HttpCode(200)
  @Throttle({ short: { limit: 5, ttl: 3600000 } }) // 5 disable attempts per hour
  staffMfaDisable(
    @Body() body: MfaCodeDto,
    @Cookies(SESSION_COOKIE_NAME) token?: string,
    @Req() req?: Request,
  ) {
    const ipAddress =
      (req?.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ??
      req?.ip ??
      '0.0.0.0';
    return this.auth.staffMfaDisable(token, body.code, ipAddress);
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  @Throttle({ short: { limit: 30, ttl: 60000 } }) // 30 logout attempts per minute
  async logout(
    @Cookies(SESSION_COOKIE_NAME) token: string | undefined,
    @Res({ passthrough: true }) res: Response,
    @Req() req?: Request,
  ) {
    const ipAddress =
      (req?.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ??
      req?.ip ??
      '0.0.0.0';
    await this.auth.logout(token, ipAddress);
    const { name, maxAge: _maxAge, ...options } = getSessionCookieOptions();
    this.adapterHost.httpAdapter.clearCookie(res, name, options);
    return { ok: true };
  }

  private setSessionCookie(res: Response, token: string) {
    const { name, ...options } = getSessionCookieOptions();
    this.adapterHost.httpAdapter.setCookie(res, name, token, options);
  }
}
