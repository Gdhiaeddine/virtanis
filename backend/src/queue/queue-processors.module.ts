import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { RenewalReminderProcessor } from './processors/renewal-reminder.processor.js';
import { SuspendServiceProcessor } from './processors/suspend-service.processor.js';
import { ProvisionServiceProcessor } from './processors/provision-service.processor.js';
import { DnsSyncProcessor } from './processors/dns-sync.processor.js';
import { BackupVerificationProcessor } from './processors/backup-verification.processor.js';
import { bullmqModuleOptions } from './bullmq.options.js';
import { QueueErrorLogger } from './queue-error-logger.js';
import { QUEUE_NAMES } from './queue.types.js';
import { ProvisionModule } from '../provision/provision.module.js';
import { PortalModule } from '../portal/portal.module.js';
import { ProvidersModule } from '../lib/providers/providers.module.js';

/** Module that provides queue processors for the worker app */
@Module({
  imports: [
    BullModule.forRoot(bullmqModuleOptions()),
    BullModule.registerQueue(
      { name: QUEUE_NAMES.RENEWAL_REMINDERS },
      { name: QUEUE_NAMES.SUSPEND_SERVICES },
      { name: QUEUE_NAMES.PROVISION_SERVICES },
      { name: QUEUE_NAMES.DNS_SYNC },
      { name: QUEUE_NAMES.BACKUP_VERIFICATION },
    ),
    ProvisionModule,
    PortalModule,
    ProvidersModule,
  ],
  providers: [
    QueueErrorLogger,
    RenewalReminderProcessor,
    SuspendServiceProcessor,
    ProvisionServiceProcessor,
    DnsSyncProcessor,
    BackupVerificationProcessor,
  ],
})
export class QueueProcessorsModule {}