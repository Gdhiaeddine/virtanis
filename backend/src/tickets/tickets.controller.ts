import { Body, Controller, Post } from '@nestjs/common';
import { Cookies } from '@nestjs/common';
import { requireSession, SESSION_COOKIE_NAME } from '../auth/session.js';
import { TicketsService } from './tickets.service.js';
import type { CreateTicketDto } from './tickets.dto.js';

@Controller('tickets')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Post()
  create(
    @Body() body: CreateTicketDto | undefined,
    @Cookies(SESSION_COOKIE_NAME) token?: string,
  ) {
    return this.tickets.create(requireSession(token), body);
  }
}
