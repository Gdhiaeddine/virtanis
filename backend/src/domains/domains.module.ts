import { Module } from '@nestjs/common';
import { DomainsController } from './domains.controller.js';
import { DomainsService } from './domains.service.js';
import { DomainRegistrationController } from './domain-registration.controller.js';
import { DomainRegistrationService } from './domain-registration.service.js';
import { DomainExpirationService } from './domain-expiration.service.js';
import { ProvidersModule } from '../lib/providers/providers.module.js';
import { QueueModule } from '../queue/queue.module.js';

@Module({
  imports: [ProvidersModule, QueueModule],
  controllers: [DomainsController, DomainRegistrationController],
  providers: [DomainsService, DomainRegistrationService, DomainExpirationService],
  exports: [DomainRegistrationService, DomainExpirationService],
})
export class DomainsModule {}
