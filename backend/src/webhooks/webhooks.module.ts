import { Module } from '@nestjs/common';
import { ProvisionModule } from '../provision/provision.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { WebhooksController } from './webhooks.controller.js';
import { WebhooksService } from './webhooks.service.js';

@Module({
  imports: [QueueModule, ProvisionModule],
  controllers: [WebhooksController],
  providers: [WebhooksService],
})
export class WebhooksModule {}
