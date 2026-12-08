import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpException,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { Cookies } from '@nestjs/common';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../auth/session.js';
import { ProvisionService } from './provision.service.js';

@Controller('provision')
export class ProvisionController {
  constructor(private readonly provision: ProvisionService) {}

  @Post()
  @HttpCode(200)
  run(
    @Body() body: Record<string, unknown> | undefined,
    @Headers('x-provision-secret') authHeader?: string,
    @Cookies(SESSION_COOKIE_NAME) token?: string,
  ) {
    const session = verifySessionToken(token);
    const internalSecret = process.env.PROVISION_INTERNAL_SECRET?.trim();

    if (!session && (!internalSecret || authHeader !== internalSecret)) {
      throw new UnauthorizedException('Unauthorized');
    }

    if (body == null) {
      throw new HttpException('Invalid JSON payload', 400);
    }

    return this.provision.run(
      body as Parameters<ProvisionService['run']>[0],
      session,
    );
  }
}
