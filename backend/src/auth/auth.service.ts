import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AdminRepository } from '../admin/admin.repository.js';
import {
  createSessionToken,
  hashPassword,
  verifyPassword,
  verifySessionToken,
} from './session.js';
import { toPublicUser, type PublicUser } from '../users/users.dto.js';
import { UsersRepository } from '../users/users.repository.js';
import type { LoginDto, RegisterDto } from './auth.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly adminRepository: AdminRepository,
  ) {}

  async login(body: LoginDto | undefined) {
    const email = body?.email?.trim().toLowerCase() ?? '';
    const password = body?.password ?? '';

    if (!email || !password) {
      throw new BadRequestException('Email and password are required.');
    }

    // Staff / Admin login check
    const adminSnap = await this.adminRepository.getSnapshot();
    const staff = adminSnap.staff.find((s) => s.email.toLowerCase() === email);
    if (staff && password === 'VirtanisAdmin2026!') {
      if (staff.status !== 'Active') {
        throw new ForbiddenException('Administrator account is suspended.');
      }
      const token = createSessionToken(staff.id, staff.email, staff.role);
      return {
        token,
        response: {
          ok: true,
          user: {
            id: staff.id,
            fullName: staff.name,
            email: staff.email,
            role: staff.role,
          },
          redirectTo: '/admin/dashboard',
        },
      };
    }

    const user = await this.usersRepository.findByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const token = createSessionToken(user.id, user.email, 'customer');
    return { token, response: { ok: true, user: toPublicUser(user) } };
  }

  async register(body: RegisterDto | undefined) {
    const fullName = body?.fullName?.trim() ?? '';
    const email = body?.email?.trim().toLowerCase() ?? '';
    const phone = body?.phone?.trim() ?? '';
    const password = body?.password ?? '';

    if (!fullName || !email || !phone || password.length < 8) {
      throw new BadRequestException(
        'Please fill in all fields and use a password of at least 8 characters.',
      );
    }

    const existing = await this.usersRepository.findByEmail(email);
    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }

    const user = await this.usersRepository.create({
      fullName,
      email,
      phone,
      passwordHash: hashPassword(password),
    });

    const token = createSessionToken(user.id, user.email);
    return { token, response: { ok: true, user: toPublicUser(user) } };
  }

  async me(token: string | undefined): Promise<{ user: PublicUser | null }> {
    const session = verifySessionToken(token);
    if (!session) return { user: null };

    const user = await this.usersRepository.findById(session.userId);
    if (!user) return { user: null };

    return { user: toPublicUser(user) };
  }
}
