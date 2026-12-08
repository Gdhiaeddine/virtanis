import { Module } from '@nestjs/common';
import { PortalModule } from '../portal/portal.module.js';
import { UsersModule } from '../users/users.module.js';
import { ProvisionController } from './provision.controller.js';
import { ProvisionService } from './provision.service.js';

@Module({
  imports: [UsersModule, PortalModule],
  controllers: [ProvisionController],
  providers: [ProvisionService],
  exports: [ProvisionService],
})
export class ProvisionModule {}
