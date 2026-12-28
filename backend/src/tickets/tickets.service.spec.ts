import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TicketsService } from './tickets.service.js';

vi.mock('../lib/mailer.js', () => ({
  sendTicketNotificationEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('TicketsService', () => {
  let usersRepository: { findById: ReturnType<typeof vi.fn> };
  let ticketsRepository: { create: ReturnType<typeof vi.fn> };
  let service: TicketsService;

  const session = {
    userId: 'usr_1',
    email: 'client@example.dz',
    role: 'customer' as const,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    usersRepository = { findById: vi.fn() };
    ticketsRepository = { create: vi.fn() };
    service = new TicketsService(usersRepository as any, ticketsRepository as any);
  });

  it('creates a support ticket for an authenticated customer', async () => {
    usersRepository.findById.mockResolvedValue({
      id: 'usr_1',
      email: 'client@example.dz',
      fullName: 'Karim Mansouri',
    });
    ticketsRepository.create.mockResolvedValue({
      id: 'tkt_0099',
      subject: 'DNS propagation question',
      message: 'Please check my NS records.',
    });

    const res = await service.create(session, {
      subject: 'DNS propagation question',
      message: 'Please check my NS records.',
    });

    expect(res.ok).toBe(true);
    expect(res.ticket.id).toBe('tkt_0099');
    expect(ticketsRepository.create).toHaveBeenCalledWith({
      userId: 'usr_1',
      email: 'client@example.dz',
      subject: 'DNS propagation question',
      message: 'Please check my NS records.',
    });
  });

  it('rejects missing subject or message', async () => {
    usersRepository.findById.mockResolvedValue({
      id: 'usr_1',
      email: 'client@example.dz',
      fullName: 'Karim Mansouri',
    });

    await expect(
      service.create(session, { subject: '  ', message: 'Hello' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects unknown session user with UnauthorizedException', async () => {
    usersRepository.findById.mockResolvedValue(null);

    await expect(
      service.create(session, { subject: 'Help', message: 'Cannot connect' }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
