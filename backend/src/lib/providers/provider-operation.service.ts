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

function instantMillis(value: unknown): number {
  if (value && typeof value === 'object' && 'epochMilliseconds' in value) {
    const millis = Number((value as { epochMilliseconds: unknown }).epochMilliseconds);
    if (Number.isFinite(millis)) return millis;
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string' || typeof value === 'number') {
    return new Date(value).getTime();
  }
  return Number.NaN;
}

function sanitizeSummary(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const output: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (/token|secret|password|passwd|authorization|cookie|valueEncrypted|session|url|uri|href/i.test(key)) continue;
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
          context.operation === 'whm.create_user_session' ||
          context.operation === 'jetbackup.downloadBackup'
            ? { issued: true }
            : value && typeof value === 'object' && !Array.isArray(value)
              ? sanitizeSummary(value)
              : { result: typeof value === 'object' ? 'object' : String(value).slice(0, 200) };
        await this.prisma.orm.ProviderOperation.where({ id: operation.id }).update({
          status: 'succeeded',
          attempts: attempt,
          responseSummary: responseSummary as any,
          completedAt,
          durationMs: Number(completedAt.epochMilliseconds - startedAt.epochMilliseconds),
        });
        await this.writeServiceEvent(context, 'Success', undefined, operation.id);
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
        await this.writeServiceEvent(context, 'Failure', normalized.code, operation.id);
        throw error;
      }
    }

    throw lastError instanceof Error ? lastError : new Error('Provider operation failed');
  }

  /**
   * Marks provider operations that were left `running` by a crashed or
   * restarted process as failed/interrupted. The original operation row is
   * preserved (attempts, summaries, linkage) so an administrator can inspect
   * it and reconcile the provider-side outcome from the Virtanis interface.
   */
  async recoverStaleOperations(
    maxAgeMs = 10 * 60 * 1000,
  ): Promise<{ recovered: number; operationIds: string[] }> {
    const now = Temporal.Now.instant();
    const cutoff = Number(now.epochMilliseconds) - maxAgeMs;
    const running = await this.prisma.orm.ProviderOperation.where({
      status: 'running',
    }).all();
    const stale = running.filter((op: any) => {
      const millis = instantMillis(op.startedAt);
      return Number.isFinite(millis) && millis <= cutoff;
    });
    const operationIds: string[] = [];
    for (const op of stale) {
      const startedMs = instantMillis(op.startedAt);
      await this.prisma.orm.ProviderOperation.where({ id: op.id }).update({
        status: 'failed',
        errorCode: 'INTERRUPTED',
        errorMessage:
          'Provider operation was interrupted before completion; reconcile the provider account state before retrying.',
        completedAt: now,
        durationMs: Number.isFinite(startedMs)
          ? Number(now.epochMilliseconds) - startedMs
          : null,
      });
      operationIds.push(op.id);
    }
    return { recovered: operationIds.length, operationIds };
  }

  /**
   * Writes a ServiceEvent linked to a HostingService. Used both by `run` and
   * by callers (such as provisioning or reconciliation) that only obtain the
   * HostingService row after the provider call has completed.
   */
  async recordServiceEvent(
    serviceId: string,
    context: ProviderOperationContext,
    outcome: 'Success' | 'Failure' = 'Success',
    errorCode?: string,
    operationId?: string,
  ): Promise<void> {
    const event = context.serviceEvent;
    if (!event || !serviceId) return;
    try {
      await this.prisma.orm.ServiceEvent.create({
        serviceId,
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
          operationId: operationId ?? null,
          internalServiceId: context.internalServiceId ?? null,
          errorCode: errorCode ?? null,
        } as any,
      });
    } catch {
      // Service event mirroring must never mask the provider result.
    }
  }

  private async writeServiceEvent(
    context: ProviderOperationContext,
    outcome: 'Success' | 'Failure',
    errorCode?: string,
    operationId?: string,
  ): Promise<void> {
    if (!context.serviceEvent || !context.internalServiceId) return;
    try {
      const service = await this.prisma.orm.HostingService.where({
        internalServiceId: context.internalServiceId,
      }).first();
      const resolved =
        service ??
        (await this.prisma.orm.HostingService.where({ id: context.internalServiceId }).first());
      if (!resolved) return;
      await this.recordServiceEvent(
        resolved.id,
        context,
        outcome,
        errorCode,
        operationId,
      );
    } catch {
      // Service event mirroring must never mask the provider result.
    }
  }
}
