import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

/** Sanitize string: trim and remove control characters */
function sanitizeString(value: string): string {
  if (typeof value !== 'string') return value;
  return value.trim().replace(/[\x00-\x1F\x7F]/g, '');
}

/** POST /api/tickets request body. */
export class CreateTicketDto {
  @IsString()
  @IsNotEmpty({ message: 'Subject is required' })
  @MinLength(3, { message: 'Subject must be at least 3 characters' })
  @MaxLength(200, { message: 'Subject is too long' })
  @Transform(({ value }) => sanitizeString(value))
  subject: string;

  @IsString()
  @IsNotEmpty({ message: 'Message is required' })
  @MinLength(10, { message: 'Message must be at least 10 characters' })
  @MaxLength(10000, { message: 'Message is too long' })
  @Transform(({ value }) => sanitizeString(value))
  message: string;
}

export interface SupportTicketRecord {
  id: string;
  userId: string;
  email: string;
  subject: string;
  message: string;
  status: 'open' | 'answered';
  createdAt: string;
}

/** Input for opening a support ticket. */
export interface CreateTicketInput {
  userId: string;
  email: string;
  subject: string;
  message: string;
}