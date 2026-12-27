import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module.js';
import { PortalModule } from '../portal/portal.module.js';
import { ProvidersModule } from '../lib/providers/providers.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { UsersModule } from '../users/users.module.js';
import { ProvisionController } from './provision.controller.js';
import { ProvisionService } from './provision.service.js';
import { ProvisioningEnqueuer } from './provisioning-enqueuer.service.js';
import { ProvisioningAdminService } from './provisioning-admin.service.js';

@Module({
  imports: [UsersModule, PortalModule, ProvidersModule, CatalogModule, QueueModule],
  controllers: [ProvisionController],
  providers: [ProvisionService, ProvisioningEnqueuer, ProvisioningAdminService],
  exports: [ProvisionService, ProvisioningEnqueuer, ProvisioningAdminService],
})
export class ProvisionModule {}
