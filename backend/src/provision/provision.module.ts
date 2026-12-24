import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module.js';
import { PortalModule } from '../portal/portal.module.js';
import { ProvidersModule } from '../lib/providers/providers.module.js';
import { UsersModule } from '../users/users.module.js';
import { ProvisionController } from './provision.controller.js';
import { ProvisionService } from './provision.service.js';

@Module({
  imports: [UsersModule, PortalModule, ProvidersModule, CatalogModule],
  controllers: [ProvisionController],
  providers: [ProvisionService],
  exports: [ProvisionService],
})
export class ProvisionModule {}
