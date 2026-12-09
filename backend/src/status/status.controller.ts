import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';
import { StatusService } from './status.service.js';

// The status page is public.
@Public()
@Controller('status')
export class StatusController {
  constructor(private readonly status: StatusService) {}

  @Get()
  getStatus() {
    return this.status.getStatus();
  }
}
