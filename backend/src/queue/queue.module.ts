import { Module } from '@nestjs/common';
import { BullModule, getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';

import { bullmqModuleOptions } from './bullmq.options.js';
import { QueueErrorLogger } from './queue-error-logger.js';
import { DeadLetterProcessor } from './processors/dead-letter.processor.js';
import { QueueProducerService } from './queue.producers.js';
import {
  QUEUE_REGISTRY,
  type QueueRegistry,
} from './queue.registry.js';
import {
  ALL_QUEUE_NAMES,
  type QueueName,
} from './queue.types.js';

const queueTokens = ALL_QUEUE_NAMES.map((name) => getQueueToken(name));

/**
 * Producer-side BullMQ module.
 *
 * The API process only ever writes to queues: processors and workers live in
 * `QueueProcessorsModule` (the worker app). This module registers all primary
 * queues and their dead-letter queues, exposes the registry + queue tokens, and
 * provides the shared producer/error-logger/DLQ inspection service. No DLQ
 * worker is started here - `DeadLetterProcessor.startDlqWorkers()` is called
 * explicitly by the worker bootstrap.
 */
@Module({
  imports: [
    BullModule.forRoot(bullmqModuleOptions()),
    BullModule.registerQueue(
      ...ALL_QUEUE_NAMES.map((name) => ({ name })),
    ),
  ],
  providers: [
    {
      provide: QUEUE_REGISTRY,
      useFactory: (...queues: Queue[]): QueueRegistry => {
        const registry: QueueRegistry = new Map();
        ALL_QUEUE_NAMES.forEach((name, index) => {
          registry.set(name as QueueName, queues[index]!);
        });
        return registry;
      },
      inject: queueTokens,
    },
    QueueErrorLogger,
    DeadLetterProcessor,
    QueueProducerService,
  ],
  exports: [
    BullModule,
    ...queueTokens,
    QUEUE_REGISTRY,
    QueueErrorLogger,
    DeadLetterProcessor,
    QueueProducerService,
  ],
})
export class QueueModule {}
