import crypto from 'node:crypto';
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
  getAuthSecret,
  hashPassword,
  verifyPassword,
  verifySessionToken,
} from './session.js';
import {
  buildOtpAuthUri,
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpSecret,
  verifyTotpCode,
} from './totp.js';
import { toPublicUser, type PublicUser } from '../users/users.dto.js';
import { UsersRepository } from '../users/users.repository.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Temporal } from 'temporal-polyfill';
import {
  sendEmailVerificationEmail,
  sendPasswordResetEmail,
} from '../lib/mailer.js';
import type { LoginDto, RegisterDto } from './auth.dto.js';
import { computeAuditHash, getPrevAuditHash } from '../admin/audit-hash.js';

const EMAIL_VERIFICATION_TTL_HOURS = 24;
const PASSWORD_RESET_TTL_HOURS = 1;
const SESSION_TTL_DAYS = 7;

function parseClientInfo(userAgent?: string): { device: string; browser: string } {
  const ua = userAgent ?? '';
  const device = /mobile|android|iphone|ipad/i.test(ua)
    ? 'Mobile Device'
    : /mac os|macintosh/i.test(ua)
      ? 'Mac Desktop'
      : /windows/i.test(ua)
        ? 'Windows PC'
        : /linux/i.test(ua)
          ? 'Linux Workstation'
          : 'Web Client';

  const browser = /edg\//i.test(ua)
    ? 'Edge'
    : /chrome\//i.test(ua)
      ? 'Chrome'
      : /firefox\//i.test(ua)
        ? 'Firefox'
        : /safari\//i.test(ua)
          ? 'Safari'
          : 'Browser';

  return { device, browser };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly adminRepository: AdminRepository,
    private readonly prisma: PrismaService,
  ) {}

  private async logStaffAuthEvent(
    staffId: number,
    staffName: string,
    action: string,
    ipAddress: string,
    result: 'Success' | 'Denied' | 'Failed',
    details?: Record<string, unknown>,
  ): Promise<void> {
    const timestamp = Temporal.Now.instant().toString();
    const prevHash = await getPrevAuditHash(this.prisma);
    const hash = computeAuditHash({
      id: '0', // placeholder, will be assigned by DB
      timestamp,
      staffId,
      staffName,
      action,
      resource: 'Staff Authentication',
      ipAddress,
      result,
      details,
    }, prevHash);

    await this.prisma.orm.AuditLogEntry.create({
      staffId,
      staffName,
      action,
      resource: 'Staff Authentication',
      ipAddress,
      result,
      details: (details ?? null) as any,
      timestamp: Temporal.Now.instant(),
      prevHash,
      hash,
    });
  }

  async login(
    body: (LoginDto & { totpCode?: string }) | undefined,
    meta?: { userAgent?: string; ipAddress?: string },
  ) {
    const email = body?.email?.trim().toLowerCase() ?? '';
    const password = body?.password ?? '';

    if (!email || !password) {
      throw new BadRequestException('Email and password are required.');
    }

    // Staff / Admin login check - query StaffMember directly for passwordHash
    const staff = await this.prisma.orm.StaffMember.where({ email }).first();

    if (staff) {
      if (staff.status !== 'Active' || staff.deletedAt) {
        throw new ForbiddenException('Administrator account is suspended.');
      }

      // Verify password using scrypt (same as customer auth)
      if (!verifyPassword(password, staff.passwordHash)) {
        await this.logStaffAuthEvent(
          staff.id,
          staff.name,
          'Staff Login',
          meta?.ipAddress || '0.0.0.0',
          'Failed',
          { reason: 'invalid_password' },
        );
        throw new UnauthorizedException('Invalid email or password.');
      }

      // Check MFA enforcement from system settings
      const settings = await this.prisma.orm.AdminSetting.where({ id: 1 }).first();
      const requireAdminMfa = settings?.requireAdminMfa ?? true;

      // TOTP challenge for staff with an enrolled authenticator
      if (
        requireAdminMfa &&
        staff.mfaEnabled &&
        staff.totpSecretEncrypted
      ) {
        const totpCode = body?.totpCode?.trim();
        if (!totpCode) {
          await this.logStaffAuthEvent(
            staff.id,
            staff.name,
            'Staff Login',
            meta?.ipAddress || '0.0.0.0',
            'Denied',
            { reason: 'mfa_code_missing' },
          );
          return {
            token: null,
            response: {
              ok: false,
              requiresTwoFactor: true,
              message: 'Two-factor authentication code required.',
            },
          };
        }
        const secret = decryptTotpSecret(
          staff.totpSecretEncrypted,
          getAuthSecret(),
        );
        if (!secret || !verifyTotpCode(secret, totpCode)) {
          await this.logStaffAuthEvent(
            staff.id,
            staff.name,
            'Staff Login',
            meta?.ipAddress || '0.0.0.0',
            'Failed',
            { reason: 'mfa_code_invalid' },
          );
          throw new UnauthorizedException('Invalid two-factor authentication code.');
        }
      }

      // Create persistent server-side session for revocation & audit
      let sessionId: string | undefined;
      sessionId = `ses_${crypto.randomBytes(12).toString('hex')}`;
      const now = Temporal.Now.instant();
      const { device, browser } = parseClientInfo(meta?.userAgent);
      await this.prisma.orm.StaffSession.create({
        id: sessionId,
        staffId: staff.id,
        device,
        browser,
        ipAddress: meta?.ipAddress || '0.0.0.0',
        lastActivity: now,
        current: false,
        createdAt: now,
        expiresAt: now.add({ hours: 24 * 7 }), // 7 days
      });

      // Update last login
      await this.prisma.orm.StaffMember.where({ id: staff.id }).update({
        lastLoginAt: now,
      });

      await this.logStaffAuthEvent(
        staff.id,
        staff.name,
        'Staff Login',
        meta?.ipAddress || '0.0.0.0',
        'Success',
        { mfaUsed: Boolean(staff.totpSecretEncrypted) },
      );

      const token = createSessionToken(String(staff.id), staff.email, staff.role, sessionId);
      return {
        token,
        response: {
          ok: true,
          user: {
            id: String(staff.id),
            fullName: staff.name,
            email: staff.email,
            role: staff.role,
            phone: '',
            createdAt: new Date().toISOString(),
          } as PublicUser,
          redirectTo: '/admin/dashboard',
        },
      };
    }

    // Load admin snapshot for customer status checks
    const adminSnap = await this.adminRepository.getSnapshot();

    const user = await this.usersRepository.findByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    // Check email verification, soft-deletion, and customer account status
    const dbUser = await this.prisma.orm.User.where({ uuid: user.id }).first();
    if (!dbUser) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    if (dbUser.deletedAt) {
      throw new ForbiddenException('This account has been deactivated.');
    }
    if (!dbUser.isVerified) {
      throw new ForbiddenException(
        'Please verify your email address before signing in. Check your inbox for the verification link.',
      );
    }

    const adminCustomer = adminSnap.customers.find(
      (c) => c.email.toLowerCase() === email,
    );
    if (
      adminCustomer &&
      (adminCustomer.status === 'Suspended' || adminCustomer.status === 'Inactive')
    ) {
      throw new ForbiddenException(
        'Your account has been suspended. Please contact support.',
      );
    }

    // Optional Two-Factor Authentication (TOTP) challenge
    if (dbUser) {
      const profile = await this.prisma.orm.PortalProfile.where({
        userId: dbUser.id,
      }).first();
      const twoFactorEnabled = dbUser.twoFactorEnabled || profile?.twoFactorEnabled;
      const notifObj =
        profile?.notifications && typeof profile.notifications === 'object'
          ? (profile.notifications as Record<string, unknown>)
          : null;
      const encryptedSecret =
        typeof notifObj?._totpSecret === 'string' ? notifObj._totpSecret : null;

      if (twoFactorEnabled && encryptedSecret) {
        const totpCode = body?.totpCode?.trim();
        if (!totpCode) {
          return {
            token: null,
            response: {
              ok: false,
              requiresTwoFactor: true,
              message: 'Two-factor authentication code required.',
            },
          };
        }
        const secret = decryptTotpSecret(encryptedSecret, getAuthSecret());
        if (!secret || !verifyTotpCode(secret, totpCode)) {
          throw new UnauthorizedException('Invalid two-factor authentication code.');
        }
      }
    }

    // Create persistent server-side session for revocation & audit
    const sessionId = `ses_${crypto.randomBytes(12).toString('hex')}`;
    const now = Temporal.Now.instant();
    const { device, browser } = parseClientInfo(meta?.userAgent);
    await this.prisma.orm.UserSession.create({
      id: sessionId,
      userId: dbUser.id,
      device,
      browser,
      ipAddress: meta?.ipAddress || '0.0.0.0',
      lastActivity: now,
      current: false,
      createdAt: now,
      expiresAt: now.add({ hours: SESSION_TTL_DAYS * 24 }),
    });
    await this.prisma.orm.User.where({ id: dbUser.id }).update({
      lastLoginAt: now,
    });

    const token = createSessionToken(user.id, user.email, 'customer', sessionId);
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

    const verificationToken = crypto.randomBytes(32).toString('hex');

    const user = await this.prisma.transaction(async (tx) => {
      const created = await tx.orm.User.create({
        uuid: `usr_${crypto.randomBytes(6).toString('hex')}`,
        email,
        fullName,
        phone,
        passwordHash: hashPassword(password),
        isVerified: false,
        createdAt: Temporal.Now.instant(),
      });

      // Create email verification token
      await tx.orm.EmailVerificationToken.create({
        id: `evt_${crypto.randomBytes(8).toString('hex')}`,
        userId: Number(created.id),
        token: verificationToken,
        expiresAt: Temporal.Now.instant().add({ hours: EMAIL_VERIFICATION_TTL_HOURS }),
        createdAt: Temporal.Now.instant(),
      });

      return created;
    });

    // Send verification email
    const verificationUrl = `${process.env.FRONTEND_URL ?? 'https://virtanis.net'}/auth/verify-email?token=${verificationToken}`;
    await sendEmailVerificationEmail({
      to: email,
      customerName: fullName,
      verificationUrl,
    });

    // Don't log in immediately - user must verify email first
    return { 
      token: null, 
      response: { 
        ok: true, 
        user: null,
        message: 'Registration successful. Please check your email to verify your account.' 
      } 
    };
  }

  async verifyEmail(token: string) {
    if (!token) {
      throw new BadRequestException('Verification token is required.');
    }

    const evt = await this.prisma.orm.EmailVerificationToken.where({ token }).first();
    if (!evt) {
      throw new BadRequestException('Invalid or expired verification token.');
    }

    if (evt.used) {
      throw new BadRequestException('This verification token has already been used.');
    }

    const now = Temporal.Now.instant();
    if (evt.expiresAt && Temporal.Instant.compare(now, evt.expiresAt) >= 0) {
      throw new BadRequestException('Verification token has expired. Please register again.');
    }

    // Mark user as verified and token as used
    await this.prisma.transaction(async (tx) => {
      await tx.orm.User.where({ id: evt.userId }).update({
        isVerified: true,
      });
      await tx.orm.EmailVerificationToken.where({ id: evt.id }).update({
        used: true,
      });
    });

    return { ok: true, message: 'Email verified successfully. You can now sign in.' };
  }

  async requestPasswordReset(email: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.usersRepository.findByEmail(normalizedEmail);
    
    // Don't reveal if email exists or not (security)
    if (!user) {
      return { ok: true, message: 'If the email exists, a password reset link has been sent.' };
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    // Get numeric user id for the token
    const dbUser = await this.prisma.orm.User.where({ email }).first();
    if (!dbUser) {
      return { ok: true, message: 'If the email exists, a password reset link has been sent.' };
    }
    await this.prisma.orm.PasswordResetToken.create({
      id: `prt_${crypto.randomBytes(8).toString('hex')}`,
      userId: dbUser.id,
      token: resetToken,
      expiresAt: Temporal.Now.instant().add({ hours: PASSWORD_RESET_TTL_HOURS }),
      createdAt: Temporal.Now.instant(),
    });

    const resetUrl = `${process.env.FRONTEND_URL ?? 'https://virtanis.net'}/login?resetToken=${resetToken}`;
    await sendPasswordResetEmail({
      to: email,
      customerName: user.fullName ?? 'Customer',
      resetUrl,
    });

    return { ok: true, message: 'If the email exists, a password reset link has been sent.' };
  }

  async resetPassword(token: string, newPassword: string) {
    if (!token || !newPassword) {
      throw new BadRequestException('Token and new password are required.');
    }
    if (newPassword.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters.');
    }

    const prt = await this.prisma.orm.PasswordResetToken.where({ token }).first();
    if (!prt) {
      throw new BadRequestException('Invalid or expired password reset token.');
    }

    if (prt.used) {
      throw new BadRequestException('This reset token has already been used.');
    }

    const now = Temporal.Now.instant();
    if (prt.expiresAt && Temporal.Instant.compare(now, prt.expiresAt) >= 0) {
      throw new BadRequestException('Password reset token has expired. Please request a new one.');
    }

    await this.prisma.transaction(async (tx) => {
      await tx.orm.User.where({ id: prt.userId }).update({
        passwordHash: hashPassword(newPassword),
      });
      await tx.orm.PasswordResetToken.where({ id: prt.id }).update({
        used: true,
      });
      // Revoke all existing sessions on password reset
      const sessions = await tx.orm.UserSession.where({ userId: prt.userId }).all();
      for (const s of sessions) {
        await tx.orm.UserSession.where({ id: s.id }).delete();
      }
    });

    return { ok: true, message: 'Password reset successfully. You can now sign in with your new password.' };
  }

  private async requireStaffSession(token: string | undefined) {
    const session = verifySessionToken(token);
    if (
      !session ||
      !session.role ||
      session.role === 'customer' ||
      !session.sessionId
    ) {
      throw new UnauthorizedException('Staff authentication required.');
    }

    const staffId = Number(session.userId);
    if (!Number.isFinite(staffId)) {
      throw new UnauthorizedException('Staff authentication required.');
    }

    const dbSession = await this.prisma.orm.StaffSession.where({
      id: session.sessionId,
    }).first();
    if (!dbSession || dbSession.staffId !== staffId) {
      throw new UnauthorizedException('Session has been revoked.');
    }
    const now = Temporal.Now.instant();
    if (dbSession.expiresAt && Temporal.Instant.compare(now, dbSession.expiresAt) >= 0) {
      await this.prisma.orm.StaffSession.where({ id: dbSession.id })
        .delete()
        .catch(() => {});
      throw new UnauthorizedException('Session has expired.');
    }

    const staff = await this.prisma.orm.StaffMember.where({
      id: dbSession.staffId,
    }).first();
    if (!staff || staff.status !== 'Active' || staff.deletedAt) {
      throw new UnauthorizedException('Staff account is unavailable.');
    }
    if (!staff.role || staff.role === 'customer') {
      throw new UnauthorizedException('Staff account is unavailable.');
    }

    return staff;
  }

  async staffMfaStatus(token: string | undefined) {
    const staff = await this.requireStaffSession(token);
    return {
      mfaEnabled: Boolean(staff.mfaEnabled),
      mfaConfigured: Boolean(staff.totpSecretEncrypted),
      pendingSetup: Boolean(staff.totpPendingEncrypted),
    };
  }

  async staffMfaSetup(token: string | undefined, ipAddress: string) {
    const staff = await this.requireStaffSession(token);
    const secret = generateTotpSecret();
    const encrypted = encryptTotpSecret(secret, getAuthSecret());
    await this.prisma.orm.StaffMember.where({ id: staff.id }).update({
      totpPendingEncrypted: encrypted,
    });
    await this.logStaffAuthEvent(
      staff.id,
      staff.name,
      'MFA Setup Initiated',
      ipAddress,
      'Success',
      {},
    );
    return {
      secret,
      otpauthUrl: buildOtpAuthUri(secret, staff.email, 'Virtanis Admin'),
    };
  }

  async staffMfaEnable(token: string | undefined, code: string | undefined, ipAddress: string) {
    const staff = await this.requireStaffSession(token);
    const normalized = (code ?? '').trim();
    if (!normalized) {
      throw new BadRequestException('Authentication code is required.');
    }
    if (!staff.totpPendingEncrypted) {
      throw new BadRequestException(
        'No pending MFA setup found. Start setup first.',
      );
    }
    const secret = decryptTotpSecret(staff.totpPendingEncrypted, getAuthSecret());
    if (!secret || !verifyTotpCode(secret, normalized)) {
      await this.logStaffAuthEvent(
        staff.id,
        staff.name,
        'MFA Enable',
        ipAddress,
        'Failed',
        { reason: 'invalid_code' },
      );
      throw new UnauthorizedException(
        'Invalid multi-factor authentication code.',
      );
    }
    await this.prisma.orm.StaffMember.where({ id: staff.id }).update({
      totpSecretEncrypted: staff.totpPendingEncrypted,
      totpPendingEncrypted: null,
      mfaEnabled: true,
    });
    await this.logStaffAuthEvent(
      staff.id,
      staff.name,
      'MFA Enabled',
      ipAddress,
      'Success',
      {},
    );
    return { ok: true, mfaEnabled: true, mfaConfigured: true };
  }

  async staffMfaDisable(token: string | undefined, code: string | undefined, ipAddress: string) {
    const staff = await this.requireStaffSession(token);
    const settings = await this.prisma.orm.AdminSetting.where({ id: 1 }).first();
    if ((settings?.requireAdminMfa ?? true) && staff.totpSecretEncrypted) {
      throw new ForbiddenException(
        'MFA is required by administrator security policy and cannot be disabled.',
      );
    }
    if (staff.totpSecretEncrypted) {
      const normalized = (code ?? '').trim();
      if (!normalized) {
        throw new BadRequestException('Authentication code is required.');
      }
      const secret = decryptTotpSecret(
        staff.totpSecretEncrypted,
        getAuthSecret(),
      );
      if (!secret || !verifyTotpCode(secret, normalized)) {
        await this.logStaffAuthEvent(
          staff.id,
          staff.name,
          'MFA Disable',
          ipAddress,
          'Failed',
          { reason: 'invalid_code' },
        );
        throw new UnauthorizedException(
          'Invalid multi-factor authentication code.',
        );
      }
    }
    await this.prisma.orm.StaffMember.where({ id: staff.id }).update({
      totpSecretEncrypted: null,
      totpPendingEncrypted: null,
      mfaEnabled: false,
    });
    await this.logStaffAuthEvent(
      staff.id,
      staff.name,
      'MFA Disabled',
      ipAddress,
      'Success',
      {},
    );
    return { ok: true, mfaEnabled: false, mfaConfigured: false };
  }

  async logout(token: string | undefined, ipAddress: string): Promise<void> {
    const session = verifySessionToken(token);
    if (!session?.sessionId) return;

    const isStaff = session.role && session.role !== 'customer';
    if (isStaff) {
      const staff = await this.prisma.orm.StaffMember.where({
        id: Number(session.userId),
      }).first();
      if (staff) {
        await this.logStaffAuthEvent(
          staff.id,
          staff.name,
          'Staff Logout',
          ipAddress,
          'Success',
          {},
        );
      }
      await this.prisma.orm.StaffSession.where({ id: session.sessionId })
        .delete()
        .catch(() => {});
    } else {
      await this.prisma.orm.UserSession.where({ id: session.sessionId })
        .delete()
        .catch(() => {});
    }
  }

  async me(token: string | undefined): Promise<{ user: PublicUser | null }> {
    const session = verifySessionToken(token);
    if (!session || !session.sessionId) return { user: null };

    const isStaff = session.role && session.role !== 'customer';
    const now = Temporal.Now.instant();

    if (isStaff) {
      const dbSession = await this.prisma.orm.StaffSession.where({
        id: session.sessionId,
      }).first();
      if (!dbSession || dbSession.staffId !== Number(session.userId)) {
        return { user: null };
      }
      if (dbSession.expiresAt && Temporal.Instant.compare(now, dbSession.expiresAt) >= 0) {
        await this.prisma.orm.StaffSession.where({ id: dbSession.id }).delete().catch(() => {});
        return { user: null };
      }
      const staff = await this.prisma.orm.StaffMember.where({
        id: dbSession.staffId,
      }).first();
      if (!staff || staff.status !== 'Active' || staff.deletedAt) {
        return { user: null };
      }
      if (!staff.role || staff.role === 'customer') {
        return { user: null };
      }
      return {
        user: {
          id: String(staff.id),
          fullName: staff.name,
          email: staff.email,
          role: staff.role,
          phone: '',
          createdAt: staff.createdAt ? staff.createdAt.toString() : new Date().toISOString(),
        } as PublicUser,
      };
    }

    const dbSession = await this.prisma.orm.UserSession.where({
      id: session.sessionId,
    }).first();
    if (!dbSession) return { user: null };
    if (dbSession.expiresAt && Temporal.Instant.compare(now, dbSession.expiresAt) >= 0) {
      await this.prisma.orm.UserSession.where({ id: dbSession.id }).delete().catch(() => {});
      return { user: null };
    }
    const dbUser = await this.prisma.orm.User.where({ id: dbSession.userId }).first();
    if (!dbUser || dbUser.deletedAt || dbUser.uuid !== session.userId) {
      return { user: null };
    }

    const user = await this.usersRepository.findById(dbUser.uuid);
    if (!user) return { user: null };

    return { user: toPublicUser(user) };
  }
}