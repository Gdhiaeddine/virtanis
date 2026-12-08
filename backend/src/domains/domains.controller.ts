import { Controller, Get, Query } from '@nestjs/common';
import { DomainsService } from './domains.service.js';

@Controller('domains')
export class DomainsController {
  constructor(private readonly domains: DomainsService) {}

  @Get('check')
  check(@Query('domain') domain?: string, @Query('exclude') exclude?: string) {
    return this.domains.check(domain ?? '', exclude ?? '');
  }
}
