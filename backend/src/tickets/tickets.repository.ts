import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { readCustomerDb, writeCustomerDb } from '../common/customer-db.js';
import type { CreateTicketInput, SupportTicketRecord } from './tickets.dto.js';

/** Data access for the `tickets` collection of `.data/virtanis-db.json`. */
@Injectable()
export class TicketsRepository {
  async create(input: CreateTicketInput): Promise<SupportTicketRecord> {
    const db = await readCustomerDb();
    const ticket: SupportTicketRecord = {
      id: `tkt_${crypto.randomBytes(5).toString('hex')}`,
      userId: input.userId,
      email: input.email.toLowerCase(),
      subject: input.subject.trim(),
      message: input.message.trim(),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    db.tickets.unshift(ticket);
    await writeCustomerDb(db);
    return ticket;
  }
}
