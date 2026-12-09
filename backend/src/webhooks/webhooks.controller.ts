import { Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request as ExpressRequest } from 'express';
import { Public } from '../auth/public.decorator.js';
import { WebhooksService } from './webhooks.service.js';

// Providers post without a session; the signature header authenticates them.
@Public()
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Post('chargily')
  @HttpCode(200)
  chargily(
    @Req() req: RawBodyRequest<ExpressRequest>,
    @Headers('signature') signature?: string,
  ) {
    return this.webhooks.handleChargily(req.rawBody, signature);
  }
}
