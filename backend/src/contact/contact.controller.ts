import { Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import type { Request as ExpressRequest } from 'express';
import { getRequestOrigin, readRawBody } from '../common/request.js';
import { ContactService } from './contact.service.js';

@Controller('contact')
export class ContactController {
  constructor(private readonly contact: ContactService) {}

  @Post()
  @HttpCode(200)
  async submit(
    @Req() req: ExpressRequest,
    @Headers('origin') origin?: string,
    @Headers('referer') referer?: string,
    @Headers('x-contact-form') contactFormSource?: string,
  ) {
    const raw = await readRawBody(req);
    return this.contact.submit(
      raw,
      req.headers['content-type'] ?? '',
      getRequestOrigin(req),
      { origin, referer, contactFormSource },
    );
  }
}
