import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

/**
 * Dedicated access point for Prisma. Marked global, so any module can inject
 * `PrismaService` without importing this one; registering `PrismaModule` in
 * `AppModule` puts it in the root context.
 */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
