import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module.js';
import { ProvidersModule } from '../lib/providers/providers.module.js';
import { ProvisionModule } from '../provision/provision.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { AdminController } from './admin.controller.js';
import { AdminRepository } from './admin.repository.js';
import { AdminService } from './admin.service.js';
import { HostingAdminService } from './hosting-admin.service.js';
import { ProvisioningController } from './provisioning.controller.js';

@Module({
  imports: [ProvisionModule, QueueModule, ProvidersModule, CatalogModule],
  controllers: [AdminController, ProvisioningController],
  providers: [AdminService, AdminRepository, HostingAdminService],
  exports: [AdminRepository],
})
export class AdminModule {}
