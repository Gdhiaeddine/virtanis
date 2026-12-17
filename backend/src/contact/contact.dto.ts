import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

/** Sanitize string: trim and remove control characters */
function sanitizeString(value: string): string {
  if (typeof value !== 'string') return value;
  return value.trim().replace(/[\x00-\x1F\x7F]/g, '');
}

/** POST /api/contact request body. */
export class ContactDto {
  @IsString()
  @IsNotEmpty({ message: 'Name is required' })
  @MinLength(2, { message: 'Name must be at least 2 characters' })
  @MaxLength(100, { message: 'Name is too long' })
  @Transform(({ value }) => sanitizeString(value))
  @Matches(/^[\p{L}\p{N}\s\-'.]+$/u, { message: 'Name contains invalid characters' })
  name: string;

  @IsEmail({}, { message: 'Invalid email format' })
  @Transform(({ value }) => sanitizeString(value).toLowerCase())
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @IsOptional()
  @IsString()
  @MaxLength(20, { message: 'Phone is too long' })
  @Transform(({ value }) => sanitizeString(value))
  @Matches(/^[\d\s+\-()]*$/, { message: 'Invalid phone format' })
  phone?: string;

  @IsString()
  @IsNotEmpty({ message: 'Subject is required' })
  @MinLength(3, { message: 'Subject must be at least 3 characters' })
  @MaxLength(200, { message: 'Subject is too long' })
  @Transform(({ value }) => sanitizeString(value))
  subject: string;

  @IsString()
  @IsNotEmpty({ message: 'Message is required' })
  @MinLength(10, { message: 'Message must be at least 10 characters' })
  @MaxLength(5000, { message: 'Message is too long' })
  @Transform(({ value }) => sanitizeString(value))
  message: string;
}

/** POST /api/contact request headers (origin/referer checks). */
export interface ContactHeaders {
  origin?: string;
  referer?: string;
  contactFormSource?: string;
}