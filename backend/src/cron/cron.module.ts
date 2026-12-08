import { Module } from '@nestjs/common';
import { PortalModule } from '../portal/portal.module.js';
import { CronController } from './cron.controller.js';
import { CronService } from './cron.service.js';

@Module({
  imports: [PortalModule],
  controllers: [CronController],
  providers: [CronService],
})
export class CronModule {}
