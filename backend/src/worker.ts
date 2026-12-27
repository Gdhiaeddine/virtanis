import { NestFactory } from '@nestjs/core';
import type { Worker } from 'bullmq';

import { attachErrorHandler } from './common/error-events.js';
import { formatErrorForLog } from './common/log-sanitizer.js';
import { QueueProcessorsModule } from './queue/queue-processors.module.js';
import { DeadLetterProcessor } from './queue/processors/dead-letter.processor.js';
import { DomainOperationsProcessor } from './queue/processors/domain-operations.processor.js';
import { EmailNotificationsProcessor } from './queue/processors/email-notifications.processor.js';
import { ExpirationHandlingProcessor } from './queue/processors/expiration-handling.processor.js';
import { PaymentReconciliationProcessor } from './queue/processors/payment-reconciliation.processor.js';
import { ProviderHealthChecksProcessor } from './queue/processors/provider-health-checks.processor.js';
import { ProvisioningSweeperService } from './queue/processors/provisioning-sweeper.service.js';
import { ProvisioningProcessor } from './queue/processors/provisioning.processor.js';
import { ServiceRenewalsProcessor } from './queue/processors/service-renewals.processor.js';
import { SuspensionProcessor } from './queue/processors/suspension.processor.js';
import { UsageSynchronizationProcessor } from './queue/processors/usage-synchronization.processor.js';
import { BackupSynchronizationProcessor } from './queue/processors/backup-synchronization.processor.js';
import { QueueProducerService } from './queue/queue.producers.js';

const SWEEPER_INTERVAL_MS = 60_000;

async function bootstrap() {
  const app = await NestFactory.create(QueueProcessorsModule);

  // Start all primary queue consumers.
  const workers: Worker[] = [
    ...app.get(ProvisioningProcessor).createWorkers(),
    app.get(DomainOperationsProcessor).createWorker(),
    app.get(PaymentReconciliationProcessor).createWorker(),
    app.get(UsageSynchronizationProcessor).createWorker(),
    app.get(ServiceRenewalsProcessor).createWorker(),
    app.get(ExpirationHandlingProcessor).createWorker(),
    app.get(SuspensionProcessor).createWorker(),
    app.get(BackupSynchronizationProcessor).createWorker(),
    app.get(EmailNotificationsProcessor).createWorker(),
    app.get(ProviderHealthChecksProcessor).createWorker(),
  ];

  // Workers re-emit Redis connection errors; without a listener BullMQ prints
  // a raw stack trace on every reconnect attempt.
  for (const worker of workers) {
    attachErrorHandler(worker, worker.name, (line) =>
      console.error(`[Worker] ${worker.name}: ${line}`),
    );
  }

  // DLQ inspection consumers only run inside the worker process.
  const deadLetterProcessor = app.get(DeadLetterProcessor);
  const dlqWorkers = deadLetterProcessor.startDlqWorkers();
  for (const worker of dlqWorkers) {
    attachErrorHandler(worker, worker.name, (line) =>
      console.error(`[Worker] ${worker.name}: ${line}`),
    );
  }

  // Repeatable maintenance schedules belong to exactly one worker bootstrap.
  await app.get(QueueProducerService).registerRepeatableJobs();

  // Recover any provisioning outbox rows that were committed but not
  // delivered (or a previous worker crashed mid-processing).
  const sweeper = app.get(ProvisioningSweeperService);
  await sweeper.sweep().catch((error) =>
    console.error('[Worker] Provisioning sweep failed:', formatErrorForLog(error)),
  );
  const sweeperTimer = setInterval(() => {
    void sweeper.sweep().catch((error) =>
      console.error('[Worker] Provisioning sweep failed:', formatErrorForLog(error)),
    );
  }, SWEEPER_INTERVAL_MS);
  sweeperTimer.unref?.();

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    console.log(`\n[Worker] Received ${signal}, shutting down workers...`);
    clearInterval(sweeperTimer);
    await Promise.all(workers.map((w) => w.close()));
    await deadLetterProcessor.onModuleDestroy();
    await app.close();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  console.log(
    `[Worker] All BullMQ workers started (${workers.length} primary, ${dlqWorkers.length} DLQ)`,
  );
}

bootstrap().catch((err) => {
  console.error('[Worker] Failed to start:', formatErrorForLog(err));
  process.exit(1);
});
