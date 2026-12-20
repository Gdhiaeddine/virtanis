import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  Matches,
} from 'class-validator';
import { Transform } from 'class-transformer';

/** Sanitize string: trim and remove control characters */
function sanitizeString(value: string): string {
  if (typeof value !== 'string') return value;
  return value.trim().replace(/[\x00-\x1F\x7F]/g, '');
}

/** POST /api/auth/login request body. */
export class LoginDto {
  @IsOptional()
  @IsEmail({}, { message: 'Invalid email format' })
  @Transform(({ value }) => sanitizeString(value).toLowerCase())
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Password is required' })
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(128, { message: 'Password is too long' })
  password: string;
}

/** POST /api/auth/register request body. */
export class RegisterDto {
  @IsString()
  @IsNotEmpty({ message: 'Full name is required' })
  @MinLength(2, { message: 'Full name must be at least 2 characters' })
  @MaxLength(100, { message: 'Full name is too long' })
  @Transform(({ value }) => sanitizeString(value))
  @Matches(/^[\p{L}\p{N}\s\-'.]+$/u, { message: 'Full name contains invalid characters' })
  fullName: string;

  @IsEmail({}, { message: 'Invalid email format' })
  @Transform(({ value }) => sanitizeString(value).toLowerCase())
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Phone is required' })
  @MinLength(8, { message: 'Phone must be at least 8 characters' })
  @MaxLength(20, { message: 'Phone is too long' })
  @Transform(({ value }) => sanitizeString(value))
  @Matches(/^[\d\s+\-()]{8,}$/, { message: 'Invalid phone format' })
  phone: string;

  @IsString()
  @IsNotEmpty({ message: 'Password is required' })
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(128, { message: 'Password is too long' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message: 'Password must contain uppercase, lowercase, and number',
  })
  password: string;
}

/** POST /api/auth/forgot-password request body. */
export class ForgotPasswordDto {
  @IsEmail({}, { message: 'Invalid email format' })
  @Transform(({ value }) => sanitizeString(value).toLowerCase())
  @IsNotEmpty({ message: 'Email is required' })
  email: string;
}

/** POST /api/auth/reset-password request body. */
export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Token is required' })
  token: string;

  @IsString()
  @IsNotEmpty({ message: 'Password is required' })
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(128, { message: 'Password is too long' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message: 'Password must contain uppercase, lowercase, and number',
  })
  password: string;
}

/** POST /api/auth/mfa/enable|disable request body. */
export class MfaCodeDto {
  @IsString()
  @IsNotEmpty({ message: 'Authentication code is required' })
  @Matches(/^\d{6}$/, { message: 'Code must be 6 digits' })
  code: string;
}