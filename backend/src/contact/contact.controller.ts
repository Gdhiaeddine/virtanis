import { Body, Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import type { Request as ExpressRequest } from 'express';
import { Public } from '../auth/public.decorator.js';
import { getRequestOrigin } from '../common/request.js';
import { ContactService } from './contact.service.js';
import { Throttle } from '@nestjs/throttler';
import { ContactDto } from './contact.dto.js';

@Public()
@Controller('contact')
@Throttle({ medium: { limit: 5, ttl: 3600000 } }) // 5 submissions per hour per IP
export class ContactController {
  constructor(private readonly contact: ContactService) {}

  @Post()
  @HttpCode(200)
  async submit(
    @Body() body: ContactDto,
    @Req() req: ExpressRequest,
    @Headers('origin') origin?: string,
    @Headers('referer') referer?: string,
    @Headers('x-contact-form') contactFormSource?: string,
  ) {
    return this.contact.submit(
      body,
      getRequestOrigin(req),
      { origin, referer, contactFormSource },
    );
  }
}
