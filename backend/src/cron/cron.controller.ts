import {
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  Post,
} from '@nestjs/common';
import { CronService } from './cron.service.js';

@Controller('cron')
export class CronController {
  constructor(private readonly cron: CronService) {}

  @Post('lifecycle')
  @HttpCode(200)
  lifecycle(@Headers('authorization') authorization?: string) {
    const cronSecret = process.env.CRON_SECRET?.trim();
    const provided = authorization?.replace(/^Bearer\s+/i, '');

    if (cronSecret && provided !== cronSecret) {
      throw new ForbiddenException('Forbidden');
    }

    return this.cron.runLifecycle();
  }
}
