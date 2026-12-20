import { Injectable } from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';
import { PrismaService } from '../../prisma/prisma.service.js';
import { redactSecrets } from '../../common/log-sanitizer.js';
import { isProviderError, normalizeProviderError } from './provider-errors.js';

export interface ProviderOperationContext {
  providerId: number | null;
  providerKind: string;
  operation: string;
  internalServiceId?: string | null;
  providerAccountRef?: string | null;
  actorType?: string | null;
  actorId?: string | null;
  idempotencyKey?: string | null;
  requestSummary?: Record<string, unknown>;
  retryable?: boolean;
  maxAttempts?: number;
  serviceEvent?: {
    eventType: string;
    title: string;
    description?: string;
    severity?: string;
    source?: string;
    userId?: number | null;
  };
}

export interface ProviderOperationResult<T> {
  operationId: string;
  value: T;
}

function sanitizeSummary(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const output: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (/token|secret|password|passwd|authorization|cookie|valueEncrypted/i.test(key)) continue;
    if (typeof entry === 'string') {
      output[key] = redactSecrets(entry).slice(0, 500);
    } else if (typeof entry === 'number' || typeof entry === 'boolean' || entry === null) {
      output[key] = entry;
    } else if (Array.isArray(entry)) {
      output[key] = entry.slice(0, 20).map((item) =>
        typeof item === 'string' ? redactSecrets(item).slice(0, 200) : item,
      );
    } else if (entry && typeof entry === 'object') {
      output[key] = sanitizeSummary(entry);
    }
  }
  return output;
}

@Injectable()
export class ProviderOperationService {
  constructor(private readonly prisma: PrismaService) {}

  async run<T>(
    context: ProviderOperationContext,
    fn: () => Promise<T>,
  ): Promise<ProviderOperationResult<T>> {
    const startedAt = Temporal.Now.instant();
    const operation = await this.prisma.orm.ProviderOperation.create({
      providerId: context.providerId ?? null,
      internalServiceId: context.internalServiceId ?? null,
      providerAccountRef: context.providerAccountRef ?? null,
      providerKind: context.providerKind,
      operation: context.operation,
      status: 'running',
      attempts: 1,
      idempotencyKey: context.idempotencyKey ?? null,
      actorType: context.actorType ?? null,
      actorId: context.actorId ?? null,
      requestSummary: sanitizeSummary(context.requestSummary) as any,
      startedAt,
    });

    const maxAttempts = Math.max(
      1,
      Math.min(context.maxAttempts ?? (context.retryable ? 2 : 1), 3),
    );
    let attempt = 1;
    let lastError: unknown;

    while (attempt <= maxAttempts) {
      try {
        const value = await fn();
        const completedAt = Temporal.Now.instant();
        const responseSummary =
          value && typeof value === 'object' && !Array.isArray(value)
            ? sanitizeSummary(value)
            : { result: typeof value === 'object' ? 'object' : String(value).slice(0, 200) };
        await this.prisma.orm.ProviderOperation.where({ id: operation.id }).update({
          status: 'succeeded',
          attempts: attempt,
          responseSummary: responseSummary as any,
          completedAt,
          durationMs: Number(completedAt.epochMilliseconds - startedAt.epochMilliseconds),
        });
        await this.writeServiceEvent(context, 'Success');
        return { operationId: operation.id, value };
      } catch (error) {
        lastError = error;
        const normalized = normalizeProviderError(error);
        const canRetry =
          context.retryable === true &&
          normalized.retryable &&
          attempt < maxAttempts;
        if (canRetry) {
          attempt += 1;
          await this.prisma.orm.ProviderOperation.where({ id: operation.id }).update({
            attempts: attempt,
          });
          continue;
        }
        const completedAt = Temporal.Now.instant();
        await this.prisma.orm.ProviderOperation.where({ id: operation.id }).update({
          status: 'failed',
          attempts: attempt,
          errorCode: normalized.code,
          errorMessage: redactSecrets(normalized.message).slice(0, 500),
          completedAt,
          durationMs: Number(completedAt.epochMilliseconds - startedAt.epochMilliseconds),
        });
        await this.writeServiceEvent(context, 'Failure', normalized.code);
        throw error;
      }
    }

    throw lastError instanceof Error ? lastError : new Error('Provider operation failed');
  }

  private async writeServiceEvent(
    context: ProviderOperationContext,
    outcome: 'Success' | 'Failure',
    errorCode?: string,
  ): Promise<void> {
    const event = context.serviceEvent;
    if (!event || !context.internalServiceId) return;
    try {
      const service = await this.prisma.orm.HostingService.where({
        internalServiceId: context.internalServiceId,
      }).first();
      const resolved =
        service ??
        (await this.prisma.orm.HostingService.where({ id: context.internalServiceId }).first());
      if (!resolved) return;
      await this.prisma.orm.ServiceEvent.create({
        serviceId: resolved.id,
        userId: event.userId ?? null,
        eventType: event.eventType as any,
        title: outcome === 'Success' ? event.title : `${event.title} failed`,
        description:
          outcome === 'Success'
            ? event.description ?? null
            : `${event.description ?? event.title}${errorCode ? ` (${errorCode})` : ''}`,
        severity: (outcome === 'Success' ? event.severity ?? 'Info' : 'Error') as any,
        source: (event.source ?? 'System') as any,
        providerRef: context.providerAccountRef ?? null,
        metadata: {
          operation: context.operation,
          errorCode: errorCode ?? null,
        } as any,
      });
    } catch {
      // Service event mirroring must never mask the provider result.
    }
  }
}
