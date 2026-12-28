import { Module } from '@nestjs/common';
import { PortalModule } from '../portal/portal.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { DomainsModule } from '../domains/domains.module.js';
import { ProvidersModule } from '../lib/providers/providers.module.js';
import { CronController } from './cron.controller.js';
import { CronService } from './cron.service.js';
import { ServiceLifecycleService } from './service-lifecycle.service.js';

@Module({
  imports: [PortalModule, QueueModule, DomainsModule, ProvidersModule],
  controllers: [CronController],
  providers: [CronService, ServiceLifecycleService],
  exports: [ServiceLifecycleService],
})
export class CronModule {}
