import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTicketInput, SupportTicketRecord } from './tickets.dto.js';

@Injectable()
export class TicketsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateTicketInput): Promise<SupportTicketRecord> {
    const user = await this.prisma.orm.User.where({ uuid: input.userId }).first();
    if (!user) {
      throw new Error(`User ${input.userId} not found`);
    }

    const now = Temporal.Now.instant();
    const subject = input.subject.trim();
    const message = input.message.trim();

    return this.prisma.transaction(async (tx) => {
      const ticket = await tx.orm.Ticket.create({
        uuid: `tkt_${crypto.randomBytes(5).toString('hex')}`,
        ticketNumber: `TKT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        userId: user.id,
        subject,
        department: 'Technical_Support',
        priority: 'Normal',
        status: 'Open',
        createdAt: now,
        updatedAt: new Date(),
      });

      await tx.orm.TicketReply.create({
        ticketId: ticket.id,
        authorName: user.fullName ?? 'Customer',
        authorRole: 'customer',
        message,
        createdAt: now,
      });

      return {
        id: ticket.uuid,
        userId: input.userId,
        email: input.email.toLowerCase(),
        subject,
        message,
        status: 'open',
        createdAt: now.toString(),
      };
    });
  }
}
