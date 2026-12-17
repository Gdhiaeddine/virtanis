import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { attachErrorHandler } from '../common/error-events.js';
import { redactSecrets } from '../common/log-sanitizer.js';
import { QUEUE_NAMES } from './queue.types.js';

/**
 * Gives every queue an `error` listener. Without one, BullMQ's connection
 * errors fall through to `console.error` and flood stdout with raw stack
 * traces whenever Redis is unreachable (see `attachQueueErrorHandler`).
 */
@Injectable()
export class QueueErrorLogger implements OnModuleInit {
  private readonly logger = new Logger(QueueErrorLogger.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.RENEWAL_REMINDERS)
    private readonly renewalReminders: Queue,
    @InjectQueue(QUEUE_NAMES.SUSPEND_SERVICES)
    private readonly suspendServices: Queue,
    @InjectQueue(QUEUE_NAMES.PROVISION_SERVICES)
    private readonly provisionServices: Queue,
    @InjectQueue(QUEUE_NAMES.DNS_SYNC) private readonly dnsSync: Queue,
    @InjectQueue(QUEUE_NAMES.BACKUP_VERIFICATION)
    private readonly backupVerification: Queue,
  ) {}

  onModuleInit(): void {
    for (const queue of this.queues()) {
      attachErrorHandler(queue, queue.name, (line) =>
        this.logger.error(`Queue "${queue.name}": ${redactSecrets(line)}`),
      );
    }
  }

  private queues(): Queue[] {
    return [
      this.renewalReminders,
      this.suspendServices,
      this.provisionServices,
      this.dnsSync,
      this.backupVerification,
    ];
  }
}
