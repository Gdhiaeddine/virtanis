import type { Queue } from 'bullmq';

import type { QueueName } from './queue.types.js';

/**
 * DI token for the map of every registered BullMQ queue keyed by its canonical
 * name. Queue modules export it so services never need 22 constructor
 * parameters just to reach a queue.
 */
export const QUEUE_REGISTRY = Symbol('QUEUE_REGISTRY');

export type QueueRegistry = Map<QueueName, Queue>;
