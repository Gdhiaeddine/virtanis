import { NestFactory } from '@nestjs/core';
import { QueueProcessorsModule } from './queue/queue-processors.module.js';
import { attachErrorHandler } from './common/error-events.js';
import { formatErrorForLog } from './common/log-sanitizer.js';
import { RenewalReminderProcessor } from './queue/processors/renewal-reminder.processor.js';
import { SuspendServiceProcessor } from './queue/processors/suspend-service.processor.js';
import { ProvisionServiceProcessor } from './queue/processors/provision-service.processor.js';
import { DnsSyncProcessor } from './queue/processors/dns-sync.processor.js';
import { BackupVerificationProcessor } from './queue/processors/backup-verification.processor.js';
import { DeadLetterProcessor } from './queue/processors/dead-letter.processor.js';

async function bootstrap() {
  const app = await NestFactory.create(QueueProcessorsModule);

  // Initialize DeadLetterProcessor to start DLQ workers
  app.get(DeadLetterProcessor);

  // Start all workers
  const workers = [
    app.get(RenewalReminderProcessor).createWorker(),
    app.get(SuspendServiceProcessor).createWorker(),
    app.get(ProvisionServiceProcessor).createWorker(),
    app.get(DnsSyncProcessor).createWorker(),
    app.get(BackupVerificationProcessor).createWorker(),
  ];

  // Workers re-emit Redis connection errors; without a listener BullMQ prints
  // a raw stack trace on every reconnect attempt.
  for (const worker of workers) {
    attachErrorHandler(worker, worker.name, (line) =>
      console.error(`[Worker] ${worker.name}: ${line}`),
    );
  }

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    console.log(`\n[Worker] Received ${signal}, shutting down workers...`);
    await Promise.all(workers.map((w) => w.close()));
    // Close DLQ workers
    const dlqProcessor = app.get(DeadLetterProcessor);
    await dlqProcessor.onModuleDestroy();
    await app.close();
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  console.log('[Worker] All BullMQ workers started (including DLQ workers)');
}

bootstrap().catch((err) => {
  console.error('[Worker] Failed to start:', formatErrorForLog(err));
  process.exit(1);
});