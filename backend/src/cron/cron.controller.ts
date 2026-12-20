import crypto from 'node:crypto';
import {
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  Post,
} from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';
import { CronService } from './cron.service.js';

function secretsMatch(provided: string | undefined, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

@Public()
@Controller('cron')
export class CronController {
  constructor(private readonly cron: CronService) {}

  @Post('lifecycle')
  @HttpCode(200)
  lifecycle(@Headers('authorization') authorization?: string) {
    const cronSecret = process.env.CRON_SECRET?.trim();
    const provided = authorization?.replace(/^Bearer\s+/i, '');

    if (!secretsMatch(provided, cronSecret)) {
      throw new ForbiddenException('Forbidden');
    }

    return this.cron.runLifecycle();
  }
}
