import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { ProvidersModule } from '../lib/providers/providers.module.js';
import { PortalController } from './portal.controller.js';
import { PortalRepository } from './portal.repository.js';
import { PortalService } from './portal.service.js';
import { NotificationsService } from './notifications.service.js';

@Module({
  imports: [UsersModule, ProvidersModule],
  controllers: [PortalController],
  providers: [PortalService, PortalRepository, NotificationsService],
  exports: [PortalRepository, NotificationsService],
})
export class PortalModule {}
