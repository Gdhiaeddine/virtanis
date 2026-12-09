import { Controller, Get, Query } from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';
import { DomainsService } from './domains.service.js';

// The domain availability checker runs before login.
@Public()
@Controller('domains')
export class DomainsController {
  constructor(private readonly domains: DomainsService) {}

  @Get('check')
  check(@Query('domain') domain?: string, @Query('exclude') exclude?: string) {
    return this.domains.check(domain ?? '', exclude ?? '');
  }
}
