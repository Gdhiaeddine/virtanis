import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ProviderOperationService } from './provider-operation.service.js';

function makePrisma(operationId: string) {
  const updateMock = vi.fn(() => Promise.resolve());
  const whereResult = { first: vi.fn(), all: vi.fn(), update: updateMock };
  const base = {
    orm: {
      ProviderOperation: {
        where: vi.fn(() => whereResult),
        create: vi.fn(() =>
          Promise.resolve({
            id: operationId,
            providerId: null,
            internalServiceId: null,
            providerAccountRef: null,
            providerKind: 'plus_datacenter',
            operation: 'whm.createacct',
            status: 'running',
            attempts: 1,
            idempotencyKey: null,
            actorType: null,
            actorId: null,
            requestSummary: {},
            startedAt: new Date(),
            completedAt: null,
            durationMs: null,
          }),
        ),
      },
      HostingService: { where: vi.fn(() => whereResult) },
      ServiceEvent: { create: vi.fn() },
    },
  };
  return { prisma: base as unknown as PrismaService, updateMock };
}

describe('ProviderOperationService.run', () => {
  it('persists a succeeded operation and writes a service event', async () => {
    const { prisma, updateMock } = makePrisma('op_1');
    const svc = new ProviderOperationService(prisma);

    (prisma.orm.HostingService.where() as any).first.mockResolvedValue({
      id: 'svc_1',
    });
    const result = await svc.run(
      {
        providerId: 1,
        providerKind: 'plus_datacenter',
        operation: 'whm.createacct',
        internalServiceId: 'sub_1',
        providerAccountRef: 'user',
        actorType: 'admin',
        actorId: '1:Admin',
        requestSummary: { username: 'user' },
        serviceEvent: {
          eventType: 'PROVISIONING_COMPLETED',
          title: 'Provisioned',
          description: 'Account created',
          source: 'Admin',
          userId: 42,
        },
      },
      async () => ({ username: 'user', ipAddress: '1.2.3.4' }),
    );

    expect(result.operationId).toBe('op_1');
    expect(result.value).toEqual({ username: 'user', ipAddress: '1.2.3.4' });
    expect((prisma.orm.ProviderOperation.create as any)).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'running', operation: 'whm.createacct' }),
    );
    expect(prisma.orm.ServiceEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'PROVISIONING_COMPLETED',
        title: 'Provisioned',
      }),
    );
    const succeeded = updateMock.mock.calls.find(
      (c: any) => c[0]?.status === 'succeeded',
    );
    expect(succeeded).toBeDefined();
    expect(succeeded[0].attempts).toBe(1);
    expect(succeeded[0].responseSummary).toEqual(
      expect.objectContaining({ username: 'user', ipAddress: '1.2.3.4' }),
    );
  });

  it('redacts credentials from error messages persisted to the operation log', async () => {
    const { prisma, updateMock } = makePrisma('op_2');
    const svc = new ProviderOperationService(prisma);

    await expect(
      svc.run(
        {
          providerId: 1,
          providerKind: 'plus_datacenter',
          operation: 'whm.createacct',
          internalServiceId: 'sub_2',
          providerAccountRef: 'user',
          actorType: 'admin',
          actorId: '1:Admin',
          requestSummary: { username: 'user' },
        },
        async () => {
          throw new Error('failed with api_token=SECRET_TOKEN');
        },
      ),
    ).rejects.toThrow(/failed with/);

    const failedUpdate = updateMock.mock.calls.find(
      (c: any) => c[0]?.status === 'failed',
    );
    expect(failedUpdate).toBeDefined();
    expect(JSON.stringify(failedUpdate[0].errorMessage)).not.toContain(
      'SECRET_TOKEN',
    );
  });

  it('marks stale running operations as failed/interrupted while preserving the row', async () => {
    const { prisma, updateMock } = makePrisma('op_stale');
    const svc = new ProviderOperationService(prisma);
    const old = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    (prisma.orm.ProviderOperation.where() as any).all.mockResolvedValue([
      { id: 'op_stale', status: 'running', startedAt: old },
      {
        id: 'op_fresh',
        status: 'running',
        startedAt: new Date().toISOString(),
      },
    ]);

    const result = await svc.recoverStaleOperations(10 * 60 * 1000);

    expect(result).toEqual({ recovered: 1, operationIds: ['op_stale'] });
    const update = updateMock.mock.calls.find((c: any) => c[0]?.status === 'failed');
    expect(update).toBeDefined();
    expect(update[0].errorCode).toBe('INTERRUPTED');
    expect(update[0].errorMessage).toMatch(/reconcile/i);
  });

  it('records a service event for a service created after the provider call', async () => {
    const { prisma } = makePrisma('op_late');
    const svc = new ProviderOperationService(prisma);
    (prisma.orm.ServiceEvent.create as any).mockResolvedValue({});

    await svc.recordServiceEvent(
      'svc_9',
      {
        providerId: 1,
        providerKind: 'plus_datacenter',
        operation: 'whm.createacct',
        internalServiceId: 'sub_9',
        providerAccountRef: 'acct9',
        serviceEvent: {
          eventType: 'PROVISIONING_COMPLETED',
          title: 'Hosting account provisioned',
          source: 'Admin',
          userId: 42,
        },
      },
      'Success',
      undefined,
      'op_late',
    );

    expect(prisma.orm.ServiceEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        serviceId: 'svc_9',
        eventType: 'PROVISIONING_COMPLETED',
        providerRef: 'acct9',
        metadata: expect.objectContaining({
          operation: 'whm.createacct',
          operationId: 'op_late',
          internalServiceId: 'sub_9',
        }),
      }),
    );
  });

  it('never persists provider session URLs in operation summaries', async () => {
    const { prisma, updateMock } = makePrisma('op_sso');
    const svc = new ProviderOperationService(prisma);

    const result = await svc.run(
      {
        providerId: 1,
        providerKind: 'plus_datacenter',
        operation: 'whm.create_user_session',
        internalServiceId: 'sub_1',
        providerAccountRef: 'user',
        requestSummary: { username: 'user', target: 'panel' },
      },
      async () => 'https://whm.example.com:2083/login?session=SUPER_SECRET_SESSION',
    );

    expect(result.value).toContain('SUPER_SECRET_SESSION');
    const succeeded = updateMock.mock.calls.find(
      (c: any) => c[0]?.status === 'succeeded',
    );
    expect(succeeded).toBeDefined();
    expect(succeeded[0].responseSummary).toEqual({ issued: true });
    expect(JSON.stringify(succeeded[0])).not.toContain('SUPER_SECRET_SESSION');
  });
});
