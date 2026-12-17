import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';
import { Throttle } from '@nestjs/throttler';
import { StatusService } from './status.service.js';

// The status page is public.
@Public()
@Throttle({ short: { limit: 30, ttl: 60000 } }) // 30 requests per minute per IP
@Controller('status')
export class StatusController {
  constructor(private readonly status: StatusService) {}

  @Get()
  getStatus() {
    return this.status.getStatus();
  }
}
