import { Module } from '@nestjs/common';
import { PortalModule } from '../portal/portal.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { DomainsModule } from '../domains/domains.module.js';
import { CronController } from './cron.controller.js';
import { CronService } from './cron.service.js';

@Module({
  imports: [PortalModule, QueueModule, DomainsModule],
  controllers: [CronController],
  providers: [CronService],
})
export class CronModule {}
