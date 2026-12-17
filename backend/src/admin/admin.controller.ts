import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpException,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Cookies } from '@nestjs/common';
import { requireSession } from '../auth/session.js';
import { isAdminRole, SESSION_COOKIE_NAME } from '../auth/session.js';
import { AdminService } from './admin.service.js';
import { DeadLetterProcessor } from '../queue/processors/dead-letter.processor.js';
import { type QueueName } from '../queue/queue.types.js';
import type { Request } from 'express';

@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly deadLetterProcessor: DeadLetterProcessor,
  ) {}

  @Get()
  getSnapshot(@Cookies(SESSION_COOKIE_NAME) token?: string) {
    const session = requireSession(token);
    if (!isAdminRole(session.role)) {
      throw new ForbiddenException('Forbidden: Staff role required');
    }
    return this.admin.getSnapshot(session);
  }

  @Post('action')
  @HttpCode(200)
  action(
    @Body() body: unknown,
    @Cookies(SESSION_COOKIE_NAME) token?: string,
    @Req() req?: Request,
  ) {
    const session = requireSession(token);
    if (!isAdminRole(session.role)) {
      throw new ForbiddenException('Forbidden');
    }
    if (body == null) {
      throw new HttpException('Invalid JSON payload', 400);
    }
    const ipAddress =
      (req?.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ??
      req?.ip ??
      '0.0.0.0';
    return this.admin.executeAction(
      session,
      body as Parameters<AdminService['executeAction']>[1],
      ipAddress,
    );
  }

  // Dead Letter Queue monitoring endpoints
  @Get('dlq/stats')
  async getDlqStats(@Cookies(SESSION_COOKIE_NAME) token?: string) {
    const session = requireSession(token);
    if (!isAdminRole(session.role)) {
      throw new ForbiddenException('Forbidden');
    }
    return this.deadLetterProcessor.getDlqStats();
  }

  @Get('dlq/jobs')
  async getDlqJobs(
    @Cookies(SESSION_COOKIE_NAME) token?: string,
    @Query('queue') queue?: string,
    @Query('limit') limit?: string,
  ) {
    const session = requireSession(token);
    if (!isAdminRole(session.role)) {
      throw new ForbiddenException('Forbidden');
    }
    if (!queue) {
      throw new HttpException('queue query parameter required', 400);
    }
    const limitNum = limit ? parseInt(limit, 10) : 50;
    return this.deadLetterProcessor.getDlqJobs(queue as QueueName, limitNum);
  }

  @Post('dlq/retry')
  @HttpCode(200)
  async retryDlqJob(
    @Cookies(SESSION_COOKIE_NAME) token?: string,
    @Body() body: { queue: string; jobId: string } = { queue: '', jobId: '' },
  ) {
    const session = requireSession(token);
    if (!isAdminRole(session.role)) {
      throw new ForbiddenException('Forbidden');
    }
    if (!body.queue || !body.jobId) {
      throw new HttpException('queue and jobId required', 400);
    }
    await this.deadLetterProcessor.retryDlqJob(body.queue as QueueName, body.jobId);
    return { ok: true, message: 'Job re-queued for retry' };
  }
}
