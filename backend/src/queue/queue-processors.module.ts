import { Module } from '@nestjs/common';

import { CatalogModule } from '../catalog/catalog.module.js';
import { ProvidersModule } from '../lib/providers/providers.module.js';
import { PortalModule } from '../portal/portal.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ProvisionModule } from '../provision/provision.module.js';
import { WebhooksModule } from '../webhooks/webhooks.module.js';
import { QueueModule } from './queue.module.js';
import { BackupSynchronizationProcessor } from './processors/backup-synchronization.processor.js';
import { DomainOperationsProcessor } from './processors/domain-operations.processor.js';
import { EmailNotificationsProcessor } from './processors/email-notifications.processor.js';
import { ExpirationHandlingProcessor } from './processors/expiration-handling.processor.js';
import { PaymentReconciliationProcessor } from './processors/payment-reconciliation.processor.js';
import { ProviderHealthChecksProcessor } from './processors/provider-health-checks.processor.js';
import { ProvisioningSweeperService } from './processors/provisioning-sweeper.service.js';
import { ProvisioningProcessor } from './processors/provisioning.processor.js';
import { ServiceRenewalsProcessor } from './processors/service-renewals.processor.js';
import { SuspensionProcessor } from './processors/suspension.processor.js';
import { UsageSynchronizationProcessor } from './processors/usage-synchronization.processor.js';

/**
 * Worker-process-only module.
 *
 * Imports the producer/queue registry from `QueueModule` (which owns the
 * single `BullModule.forRoot` registration) and registers every queue
 * consumer. The API app never imports this module.
 */
@Module({
  imports: [
    QueueModule,
    PrismaModule,
    ProvisionModule,
    PortalModule,
    ProvidersModule,
    CatalogModule,
    WebhooksModule,
  ],
  providers: [
    ProvisioningProcessor,
    DomainOperationsProcessor,
    PaymentReconciliationProcessor,
    UsageSynchronizationProcessor,
    ServiceRenewalsProcessor,
    ExpirationHandlingProcessor,
    SuspensionProcessor,
    BackupSynchronizationProcessor,
    EmailNotificationsProcessor,
    ProviderHealthChecksProcessor,
    ProvisioningSweeperService,
  ],
  exports: [
    ProvisioningProcessor,
    DomainOperationsProcessor,
    PaymentReconciliationProcessor,
    UsageSynchronizationProcessor,
    ServiceRenewalsProcessor,
    ExpirationHandlingProcessor,
    SuspensionProcessor,
    BackupSynchronizationProcessor,
    EmailNotificationsProcessor,
    ProviderHealthChecksProcessor,
    ProvisioningSweeperService,
  ],
})
export class QueueProcessorsModule {}
