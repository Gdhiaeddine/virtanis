import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import { hashPassword } from './session.js';

vi.mock('../lib/mailer.js', () => ({
  sendEmailVerificationEmail: vi.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('AuthService functional flows (registration, login, password reset)', () => {
  let usersRepository: {
    findByEmail: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
  };
  let adminRepository: {
    getSnapshot: ReturnType<typeof vi.fn>;
    saveSnapshot: ReturnType<typeof vi.fn>;
    ensureStaffMember: ReturnType<typeof vi.fn>;
  };
  let prisma: {
    orm: Record<string, any>;
    transaction: ReturnType<typeof vi.fn>;
  };
  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    usersRepository = {
      findByEmail: vi.fn(),
      findById: vi.fn(),
    };
    adminRepository = {
      getSnapshot: vi.fn().mockResolvedValue({ staff: [], auditLogs: [], customers: [] }),
      saveSnapshot: vi.fn().mockResolvedValue(undefined),
      ensureStaffMember: vi.fn(),
    };
    prisma = {
      orm: {
        User: {
          where: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null), update: vi.fn() })),
          create: vi.fn(),
        },
        StaffMember: {
          where: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null) })),
        },
        PortalProfile: {
          where: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null) })),
        },
        EmailVerificationToken: {
          where: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null), update: vi.fn() })),
          create: vi.fn(),
        },
        PasswordResetToken: {
          where: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null), update: vi.fn() })),
          create: vi.fn(),
        },
        UserSession: {
          create: vi.fn().mockResolvedValue({ id: 'sess_1' }),
          where: vi.fn(() => ({ all: vi.fn().mockResolvedValue([]), delete: vi.fn() })),
        },
      },
      transaction: vi.fn(async (cb: (tx: any) => Promise<any>) => cb({ orm: prisma.orm })),
    };

    service = new AuthService(
      usersRepository as any,
      adminRepository as any,
      prisma as any,
    );
  });

  it('registers a new customer, creates a verification token, and does not auto-login', async () => {
    usersRepository.findByEmail.mockResolvedValue(null);
    prisma.orm.User.create.mockResolvedValue({
      id: 42,
      uuid: 'usr_abc123',
      email: 'amina@example.dz',
      fullName: 'Amina Benali',
      phone: '+213550001122',
    });
    prisma.orm.EmailVerificationToken.create.mockResolvedValue({ id: 'evt_1' });

    const res = await service.register({
      fullName: 'Amina Benali',
      email: 'Amina@example.dz',
      phone: '+213550001122',
      password: 'StrongPassword123!',
    });

    expect(res.token).toBeNull();
    expect(res.response.ok).toBe(true);
    expect(prisma.orm.User.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'amina@example.dz',
        fullName: 'Amina Benali',
        isVerified: false,
      }),
    );
    expect(prisma.orm.EmailVerificationToken.create).toHaveBeenCalledTimes(1);
  });

  it('rejects duplicate email registration with ConflictException', async () => {
    usersRepository.findByEmail.mockResolvedValue({ id: '1', email: 'amina@example.dz' });

    await expect(
      service.register({
        fullName: 'Amina Benali',
        email: 'amina@example.dz',
        phone: '+213550001122',
        password: 'StrongPassword123!',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects short password on registration with BadRequestException', async () => {
    await expect(
      service.register({
        fullName: 'Amina',
        email: 'amina@example.dz',
        phone: '+213550001122',
        password: 'short',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('authenticates a verified customer and returns a session token', async () => {
    const passwordHash = hashPassword('ValidPass123!');
    usersRepository.findByEmail.mockResolvedValue({
      id: 'usr_abc123',
      uuid: 'usr_abc123',
      email: 'amina@example.dz',
      fullName: 'Amina Benali',
      phone: '+213550001122',
      passwordHash,
      isVerified: true,
      role: 'customer',
      status: 'Active',
    });
    prisma.orm.User.where.mockImplementation((filter: any) => {
      if (filter?.uuid === 'usr_abc123') {
        return {
          first: vi.fn().mockResolvedValue({
            id: 42,
            uuid: 'usr_abc123',
            email: 'amina@example.dz',
            deletedAt: null,
            isVerified: true,
          }),
        };
      }
      return { first: vi.fn().mockResolvedValue(null), update: vi.fn() };
    });

    const res = await service.login(
      { email: 'amina@example.dz', password: 'ValidPass123!' },
      { ipAddress: '127.0.0.1', userAgent: 'Vitest' },
    );

    expect(res.token).toBeTruthy();
    expect(res.response.ok).toBe(true);
    expect(res.response.user?.email).toBe('amina@example.dz');
  });

  it('rejects invalid password with UnauthorizedException', async () => {
    usersRepository.findByEmail.mockResolvedValue({
      id: '42',
      email: 'amina@example.dz',
      passwordHash: hashPassword('ValidPass123!'),
      isVerified: true,
      role: 'customer',
      status: 'Active',
    });

    await expect(
      service.login(
        { email: 'amina@example.dz', password: 'WrongPassword!' },
        { ipAddress: '127.0.0.1', userAgent: 'Vitest' },
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('creates a password reset token for an existing user and returns generic success', async () => {
    usersRepository.findByEmail.mockResolvedValue({
      id: '42',
      email: 'amina@example.dz',
      fullName: 'Amina Benali',
    });
    prisma.orm.User.where.mockReturnValue({
      first: vi.fn().mockResolvedValue({ id: 42, email: 'amina@example.dz' }),
    });
    prisma.orm.PasswordResetToken.create.mockResolvedValue({ id: 'prt_1' });

    const res = await service.requestPasswordReset('amina@example.dz');
    expect(res.ok).toBe(true);
    expect(prisma.orm.PasswordResetToken.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 42 }),
    );
  });

  it('resets password when token is valid and revokes existing sessions', async () => {
    const updateUser = vi.fn().mockResolvedValue(undefined);
    const updateToken = vi.fn().mockResolvedValue(undefined);
    const deleteSession = vi.fn().mockResolvedValue(undefined);

    prisma.orm.PasswordResetToken.where.mockImplementation((filter: any) => {
      if (filter.token) {
        return {
          first: vi.fn().mockResolvedValue({
            id: 'prt_1',
            userId: 42,
            token: 'valid_tok',
            used: false,
            expiresAt: Temporal.Now.instant().add({ minutes: 30 }),
          }),
        };
      }
      return { update: updateToken };
    });
    prisma.orm.User.where.mockReturnValue({ update: updateUser });
    prisma.orm.UserSession.where.mockImplementation((filter: any) => {
      if (filter.userId) {
        return { all: vi.fn().mockResolvedValue([{ id: 'sess_old' }]) };
      }
      return { delete: deleteSession };
    });

    const res = await service.resetPassword('valid_tok', 'NewStrongPass123!');
    expect(res.ok).toBe(true);
    expect(updateUser).toHaveBeenCalledTimes(1);
    expect(updateToken).toHaveBeenCalledWith({ used: true });
    expect(deleteSession).toHaveBeenCalledTimes(1);
  });

  it('rejects expired password reset token with BadRequestException', async () => {
    prisma.orm.PasswordResetToken.where.mockReturnValue({
      first: vi.fn().mockResolvedValue({
        id: 'prt_expired',
        userId: 42,
        token: 'expired_tok',
        used: false,
        expiresAt: Temporal.Now.instant().subtract({ minutes: 5 }),
      }),
    });

    await expect(
      service.resetPassword('expired_tok', 'NewStrongPass123!'),
    ).rejects.toThrow(BadRequestException);
  });
});
