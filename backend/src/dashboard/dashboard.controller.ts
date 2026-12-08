import { Controller, Get } from '@nestjs/common';
import { Cookies } from '@nestjs/common';
import { SESSION_COOKIE_NAME } from '../auth/session.js';
import { requireSession } from '../auth/session.js';
import { DashboardService } from './dashboard.service.js';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  getDashboard(@Cookies(SESSION_COOKIE_NAME) token?: string) {
    return this.dashboard.getDashboard(requireSession(token));
  }
}
