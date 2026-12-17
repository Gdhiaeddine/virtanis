import {
  Controller,
  Get,
  Query,
} from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';
import { Throttle } from '@nestjs/throttler';
import { DomainsService } from './domains.service.js';

// The domain availability checker runs before login.
@Public()
@Throttle({ short: { limit: 30, ttl: 60000 } }) // 30 checks per minute per IP
@Controller('domains')
export class DomainsController {
  constructor(private readonly domains: DomainsService) {}

  @Get('check')
  check(@Query('domain') domain?: string, @Query('exclude') exclude?: string) {
    return this.domains.check(domain ?? '', exclude ?? '');
  }
}
