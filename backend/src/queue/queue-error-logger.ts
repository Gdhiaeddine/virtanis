import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { attachErrorHandler } from '../common/error-events.js';
import { redactSecrets } from '../common/log-sanitizer.js';
import {
  QUEUE_REGISTRY,
  type QueueRegistry,
} from './queue.registry.js';

/**
 * Gives every queue an `error` listener. Without one, BullMQ's connection
 * errors fall through to `console.error` and flood stdout with raw stack
 * traces whenever Redis is unreachable (see `attachQueueErrorHandler`).
 */
@Injectable()
export class QueueErrorLogger implements OnModuleInit {
  private readonly logger = new Logger(QueueErrorLogger.name);

  constructor(
    @Inject(QUEUE_REGISTRY)
    private readonly queues: QueueRegistry,
  ) {}

  onModuleInit(): void {
    for (const [name, queue] of this.queues) {
      attachErrorHandler(queue, name, (line) =>
        this.logger.error(`Queue "${name}": ${redactSecrets(line)}`),
      );
    }
  }
}
