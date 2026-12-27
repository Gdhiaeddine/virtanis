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
import {
  CurrentUser,
} from '../auth/auth.guard.js';
import {
  isAdminRole,
  type SessionPayload,
} from '../auth/session.js';
import { AdminService } from './admin.service.js';
import { canPerformAdminAction } from './admin.helpers.js';
import { DeadLetterProcessor } from '../queue/processors/dead-letter.processor.js';
import { type PrimaryQueueName, type QueueName } from '../queue/queue.types.js';
import type { Request } from 'express';

@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly deadLetterProcessor: DeadLetterProcessor,
  ) {}

  @Get()
  getSnapshot(@CurrentUser() session: SessionPayload) {
    if (!isAdminRole(session.role)) {
      throw new ForbiddenException('Forbidden: Staff role required');
    }
    return this.admin.getSnapshot(session);
  }

  @Post('action')
  @HttpCode(200)
  action(
    @Body() body: unknown,
    @CurrentUser() session: SessionPayload,
    @Req() req?: Request,
  ) {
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
  async getDlqStats(@CurrentUser() session: SessionPayload) {
    if (
      !isAdminRole(session.role) ||
      !canPerformAdminAction(session.role, 'job.retry')
    ) {
      throw new ForbiddenException('Insufficient role permissions for this operation.');
    }
    return this.deadLetterProcessor.getDlqStats();
  }

  @Get('dlq/jobs')
  async getDlqJobs(
    @CurrentUser() session: SessionPayload,
    @Query('queue') queue?: string,
    @Query('limit') limit?: string,
  ) {
    if (
      !isAdminRole(session.role) ||
      !canPerformAdminAction(session.role, 'job.retry')
    ) {
      throw new ForbiddenException('Insufficient role permissions for this operation.');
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
    @CurrentUser() session: SessionPayload,
    @Body() body: { queue: string; jobId: string } = { queue: '', jobId: '' },
  ) {
    if (
      !isAdminRole(session.role) ||
      !canPerformAdminAction(session.role, 'job.retry')
    ) {
      throw new ForbiddenException('Insufficient role permissions for this operation.');
    }
    if (!body.queue || !body.jobId) {
      throw new HttpException('queue and jobId required', 400);
    }
    await this.deadLetterProcessor.retryDlqJob(
      body.queue as PrimaryQueueName,
      body.jobId,
    );
    return { ok: true, message: 'Job re-queued for retry' };
  }
}
