import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
} from '@nestjs/common';
import type { Request as ExpressRequest } from 'express';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../auth/session.js';
import { Cookies } from '@nestjs/common';
import { getRequestOrigin } from '../common/request.js';
import { CheckoutService } from './checkout.service.js';

@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Post()
  @HttpCode(200)
  submit(
    @Body() body: unknown,
    @Cookies(SESSION_COOKIE_NAME) token: string | undefined,
    @Req() req: ExpressRequest,
  ) {
    if (body == null) {
      throw new BadRequestException('Invalid JSON payload.');
    }
    const session = verifySessionToken(token);
    const idempotencyKey = req.headers['idempotency-key'] as string | undefined;
    return this.checkout.submit(
      body as Parameters<CheckoutService['submit']>[0],
      session,
      getRequestOrigin(req),
      idempotencyKey,
    );
  }
}
