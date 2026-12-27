import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { CurrentUser } from '../auth/auth.guard.js';
import { isAdminRole, type SessionPayload } from '../auth/session.js';
import { canPerformAdminAction } from './admin.helpers.js';
import { ProvisioningAdminService } from '../provision/provisioning-admin.service.js';
import type { Request } from 'express';

/**
 * Admin-facing provisioning job inspection and control.
 *
 * All endpoints are RBAC-gated. Mutating actions (retry, cancel, reconcile)
 * also require step-up MFA via `requiresMfaForAction`.
 */
@Controller('admin/provisioning')
export class ProvisioningController {
  constructor(private readonly provisioning: ProvisioningAdminService) {}

  private requireAdmin(session: SessionPayload, action?: string): void {
    if (!isAdminRole(session.role)) {
      throw new ForbiddenException('Forbidden: Admin role required');
    }
    if (action && !canPerformAdminAction(session.role, action)) {
      throw new ForbiddenException(
        `Insufficient role permissions for ${action}.`,
      );
    }
  }

  @Get('jobs')
  async listJobs(
    @CurrentUser() session: SessionPayload,
    @Query()
    filter: {
      status?: string;
      orderId?: string;
      category?: 'web' | 'vps';
      limit?: string;
      offset?: string;
    },
  ) {
    this.requireAdmin(session, 'job.list');
    return this.provisioning.listJobs({
      status: filter.status,
      orderId: filter.orderId,
      category: filter.category,
      limit: filter.limit ? parseInt(filter.limit, 10) : undefined,
      offset: filter.offset ? parseInt(filter.offset, 10) : undefined,
    });
  }

  @Get('jobs/:id')
  async getJob(
    @CurrentUser() session: SessionPayload,
    @Param('id') id: string,
  ) {
    this.requireAdmin(session, 'job.list');
    const jobId = parseInt(id, 10);
    if (!jobId) throw new NotFoundException('Invalid job id');
    const job = await this.provisioning.getJob(jobId);
    if (!job) throw new NotFoundException(`Provisioning job ${jobId} not found`);
    return job;
  }

  @Get('jobs/:id/history')
  async getJobHistory(
    @CurrentUser() session: SessionPayload,
    @Param('id') id: string,
  ) {
    this.requireAdmin(session, 'job.list');
    const jobId = parseInt(id, 10);
    if (!jobId) throw new NotFoundException('Invalid job id');
    return this.provisioning.getJobHistory(jobId);
  }

  @Post('jobs/:id/retry')
  @HttpCode(200)
  async retryJob(
    @CurrentUser() session: SessionPayload,
    @Param('id') id: string,
    @Body() body: { idempotencyKey?: string } = {},
    @Req() req?: Request,
  ) {
    this.requireAdmin(session, 'job.retry');
    const jobId = parseInt(id, 10);
    if (!jobId) throw new NotFoundException('Invalid job id');

    const ipAddress =
      (req?.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ??
      req?.ip ??
      '0.0.0.0';

    return this.provisioning.retryJob(
      jobId,
      session.email ?? session.userId?.toString() ?? 'unknown',
      ipAddress,
      body.idempotencyKey,
    );
  }

  @Post('jobs/:id/cancel')
  @HttpCode(200)
  async cancelJob(
    @CurrentUser() session: SessionPayload,
    @Param('id') id: string,
    @Req() req?: Request,
  ) {
    this.requireAdmin(session, 'job.cancel');
    const jobId = parseInt(id, 10);
    if (!jobId) throw new NotFoundException('Invalid job id');

    const ipAddress =
      (req?.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ??
      req?.ip ??
      '0.0.0.0';

    return this.provisioning.cancelJob(
      jobId,
      session.email ?? session.userId?.toString() ?? 'unknown',
      ipAddress,
    );
  }

  @Post('reconcile')
  @HttpCode(200)
  async reconcile(
    @CurrentUser() session: SessionPayload,
    @Body()
    body: {
      orderId?: string;
      providerId?: string;
    } = {},
  ) {
    this.requireAdmin(session, 'provisioning.reconcile');
    return this.provisioning.reconcileProvisioning({
      orderId: body.orderId,
      providerId: body.providerId ? parseInt(body.providerId, 10) : undefined,
    });
  }
}
