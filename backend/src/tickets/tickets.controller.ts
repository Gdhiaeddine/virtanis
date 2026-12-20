import { Body, Controller, Post } from '@nestjs/common';
import { Cookies } from '@nestjs/common';
import { requireSession, SESSION_COOKIE_NAME } from '../auth/session.js';
import { Roles } from '../auth/roles.guard.js';
import { TicketsService } from './tickets.service.js';
import { CreateTicketDto } from './tickets.dto.js';
import { Throttle } from '@nestjs/throttler';

@Roles('customer')
@Controller('tickets')
@Throttle({ medium: { limit: 10, ttl: 3600000 } }) // 10 tickets per hour per user
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Post()
  create(
    @Body() body: CreateTicketDto,
    @Cookies(SESSION_COOKIE_NAME) token?: string,
  ) {
    return this.tickets.create(requireSession(token), body);
  }
}
