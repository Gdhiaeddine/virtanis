import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { SessionPayload } from '../auth/session.js';
import { sendTicketNotificationEmail } from '../lib/mailer.js';
import { UsersRepository } from '../users/users.repository.js';
import { TicketsRepository } from './tickets.repository.js';
import type { CreateTicketDto } from './tickets.dto.js';

@Injectable()
export class TicketsService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly ticketsRepository: TicketsRepository,
  ) {}

  async create(session: SessionPayload, body: CreateTicketDto | undefined) {
    const user = await this.usersRepository.findById(session.userId);
    if (!user) {
      throw new UnauthorizedException('Unauthorized');
    }

    if (body == null) {
      throw new BadRequestException('Invalid request body.');
    }

    const subject = body.subject?.trim() ?? '';
    const message = body.message?.trim() ?? '';
    if (!subject || !message) {
      throw new BadRequestException('Subject and message are required.');
    }

    const ticket = await this.ticketsRepository.create({
      userId: user.id,
      email: user.email,
      subject,
      message,
    });

    await sendTicketNotificationEmail({
      to: user.email,
      ticketNumber: `TKT-${ticket.id.slice(-4).toUpperCase()}`,
      subject,
      authorName: user.fullName,
      message,
      isStaffReply: false,
    });

    return { ok: true, ticket };
  }
}
