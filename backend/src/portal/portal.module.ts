import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { PortalController } from './portal.controller.js';
import { PortalRepository } from './portal.repository.js';
import { PortalService } from './portal.service.js';

@Module({
  imports: [UsersModule],
  controllers: [PortalController],
  providers: [PortalService, PortalRepository],
  exports: [PortalRepository],
})
export class PortalModule {}
