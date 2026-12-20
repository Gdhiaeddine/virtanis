import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
} from '@nestjs/common';
import type { Request as ExpressRequest } from 'express';
import { Public } from '../auth/public.decorator.js';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../auth/session.js';
import { Cookies } from '@nestjs/common';
import { getRequestOrigin } from '../common/request.js';
import { CheckoutService } from './checkout.service.js';
import { Throttle } from '@nestjs/throttler';
import { CheckoutPayload } from './checkout.dto.js';

// Checkout is open to visitors; a session cookie, when present, links the order.
@Public()
@Controller('checkout')
@Throttle({ medium: { limit: 20, ttl: 3600000 } }) // 20 checkout attempts per hour per user
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Post()
  @HttpCode(200)
  submit(
    @Body() body: CheckoutPayload,
    @Cookies(SESSION_COOKIE_NAME) token: string | undefined,
    @Req() req: ExpressRequest,
  ) {
    const session = verifySessionToken(token);
    const idempotencyKey = req.headers['idempotency-key'] as string | undefined;
    return this.checkout.submit(
      body,
      session,
      getRequestOrigin(req),
      idempotencyKey,
    );
  }
}
