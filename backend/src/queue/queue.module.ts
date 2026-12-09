import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ProvidersModule } from '../lib/providers/providers.module.js';
import { ProvisionModule } from '../provision/provision.module.js';
import { PortalModule } from '../portal/portal.module.js';

import { RenewalReminderProcessor } from './processors/renewal-reminder.processor.js';
import { SuspendServiceProcessor } from './processors/suspend-service.processor.js';
import { ProvisionServiceProcessor } from './processors/provision-service.processor.js';
import { DnsSyncProcessor } from './processors/dns-sync.processor.js';
import { BackupVerificationProcessor } from './processors/backup-verification.processor.js';
import { DeadLetterProcessor } from './processors/dead-letter.processor.js';
import { bullmqModuleOptions } from './bullmq.options.js';
import { QueueErrorLogger } from './queue-error-logger.js';
import { QUEUE_NAMES } from './queue.types.js';

/** BullMQ module configuration - provides queues and processors for enqueueing */
@Module({
  imports: [
    ProvidersModule,
    ProvisionModule,
    PortalModule,
    BullModule.forRoot(bullmqModuleOptions()),
    BullModule.registerQueue(
      { name: QUEUE_NAMES.RENEWAL_REMINDERS },
      { name: QUEUE_NAMES.SUSPEND_SERVICES },
      { name: QUEUE_NAMES.PROVISION_SERVICES },
      { name: QUEUE_NAMES.DNS_SYNC },
      { name: QUEUE_NAMES.BACKUP_VERIFICATION },
      // Dead Letter Queues
      { name: QUEUE_NAMES.RENEWAL_REMINDERS_DLQ },
      { name: QUEUE_NAMES.SUSPEND_SERVICES_DLQ },
      { name: QUEUE_NAMES.PROVISION_SERVICES_DLQ },
      { name: QUEUE_NAMES.DNS_SYNC_DLQ },
      { name: QUEUE_NAMES.BACKUP_VERIFICATION_DLQ },
    ),
  ],
  providers: [
    QueueErrorLogger,
    DeadLetterProcessor,
    RenewalReminderProcessor,
    SuspendServiceProcessor,
    ProvisionServiceProcessor,
    DnsSyncProcessor,
    BackupVerificationProcessor,
  ],
  exports: [
    BullModule,
    DeadLetterProcessor,
    RenewalReminderProcessor,
    SuspendServiceProcessor,
    ProvisionServiceProcessor,
    DnsSyncProcessor,
    BackupVerificationProcessor,
  ],
})
export class QueueModule {}