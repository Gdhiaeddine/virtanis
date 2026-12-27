import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { HttpException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebhooksService } from './webhooks.service.js';
import { DATA_DIR } from '../common/json-file.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ProvisioningEnqueuer } from '../provision/provisioning-enqueuer.service.js';
import type { QueueProducerService } from '../queue/queue.producers.js';

const SECRET = 'whsec_test';
const ORDER_ID = 'VRT-20261214-WH00';
const IDEMPOTENCY_FILE = path.join(DATA_DIR, 'webhook-idempotency.json');

type Row = Record<string, unknown>;

interface Table {
  rows: Row[];
  where(filter: Row): {
    first(): Promise<Row | null>;
    all(): Promise<Row[]>;
    update(data: Row): Promise<void>;
  };
  create(data: Row): Promise<Row>;
}

/** Just enough of the ORM surface for the payment-confirmation transaction. */
function makeTable(seed: Row[] = []): Table {
  let seq = 0;
  return {
    rows: seed,
    where(filter) {
      const match = (row: Row) =>
        Object.entries(filter).every(([key, value]) => row[key] === value);
      return {
        first: async () => seed.find(match) ?? null,
        all: async () => seed.filter(match),
        update: async (data) => {
          for (const row of seed.filter(match)) Object.assign(row, data);
        },
      };
    },
    create: async (data) => {
      const row = { id: ++seq, ...data };
      seed.push(row);
      return row;
    },
  };
}

/**
 * Runs the callback like `db.transaction` does and restores every table if it
 * throws, so a test can observe that nothing committed.
 */
function makeTransaction(tables: Record<string, Table>) {
  return vi.fn(
    async (fn: (tx: { orm: Record<string, Table> }) => Promise<unknown>) => {
      // Row objects are mutated in place, so the snapshot has to copy them.
      const snapshots = Object.values(tables).map((table) =>
        table.rows.map((row) => ({ ...row })),
      );
      try {
        return await fn({ orm: tables });
      } catch (err) {
        Object.values(tables).forEach((table, index) => {
          table.rows.splice(0, table.rows.length, ...snapshots[index]!);
        });
        throw err;
      }
    },
  );
}

function signedDelivery(checkoutId: string) {
  const body = JSON.stringify({
    type: 'checkout.paid',
    data: {
      id: checkoutId,
      amount: 4990,
      currency: 'DZD',
      metadata: { orderId: ORDER_ID, planId: 'v-business' },
    },
  });
  return { body, signature: createHmac('sha256', SECRET).update(body).digest('hex') };
}

const originalEnv = {
  chargily: process.env.CHARGILY_API_KEY,
  resend: process.env.RESEND_API_KEY,
};

function restoreEnv(name: keyof typeof originalEnv, value: string | undefined) {
  if (value === undefined) {
    delete process.env[name === 'chargily' ? 'CHARGILY_API_KEY' : 'RESEND_API_KEY'];
  } else {
    process.env[name === 'chargily' ? 'CHARGILY_API_KEY' : 'RESEND_API_KEY'] = value;
  }
}

describe('WebhooksService payment confirmation', () => {
  let tables: Record<string, Table>;
  let transaction: ReturnType<typeof makeTransaction>;
  let enqueueProvisioning: ReturnType<typeof vi.fn>;
  let service: WebhooksService;

  function setup() {
    tables = {
      Order: makeTable([
        { id: 1, orderId: ORDER_ID, userId: null, status: 'Pending_Payment' },
      ]),
      Payment: makeTable(),
      Transaction: makeTable(),
      WebhookEvent: makeTable(),
      ProvisioningJob: makeTable(),
    };
    transaction = makeTransaction(tables);
    enqueueProvisioning = vi.fn(async () => undefined);
    const enqueuer = new ProvisioningEnqueuer(
      {} as PrismaService,
      { enqueueProvisioning } as unknown as QueueProducerService,
    );
    service = new WebhooksService(enqueuer, {
      db: { transaction },
    } as unknown as PrismaService);
  }

  async function deliver(checkoutId: string) {
    const { body, signature } = signedDelivery(checkoutId);
    return service.handleChargily(Buffer.from(body), signature);
  }

  beforeEach(() => {
    setup();
    process.env.CHARGILY_API_KEY = SECRET;
    delete process.env.RESEND_API_KEY;
  });

  afterEach(() => {
    restoreEnv('chargily', originalEnv.chargily);
    restoreEnv('resend', originalEnv.resend);
    fs.rmSync(IDEMPOTENCY_FILE, { force: true });
    vi.restoreAllMocks();
  });

  it('commits the order, the payment, the ledger and the provisioning outbox in one transaction', async () => {
    await deliver('chg_wh_1');

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
      timeout: 5000,
    });

    expect(tables.Order.rows[0]).toMatchObject({ status: 'Paid' });
    expect(tables.Payment.rows).toHaveLength(1);
    expect(tables.Payment.rows[0]).toMatchObject({
      reference: ORDER_ID,
      providerRef: 'chg_wh_1',
      status: 'Succeeded',
      amountDzd: '4990',
    });
    expect(tables.Transaction.rows).toHaveLength(1);
    expect(tables.Transaction.rows[0]).toMatchObject({
      reference: 'chg_wh_1',
      status: 'Succeeded',
      paymentMethod: 'Chargily',
    });

    expect(tables.ProvisioningJob.rows).toHaveLength(1);
    expect(tables.ProvisioningJob.rows[0]).toMatchObject({
      externalId: `provision:${ORDER_ID}`,
      orderId: ORDER_ID,
      status: 'Queued',
      category: 'web',
      planId: 'v-business',
      dispatchCount: 1,
      currentStep: 'pending',
    });
    expect(tables.ProvisioningJob.rows[0].lastDispatchAt).toBeDefined();

    expect(tables.WebhookEvent.rows).toHaveLength(1);
    expect(tables.WebhookEvent.rows[0]).toMatchObject({
      source: 'chargily',
      eventType: 'checkout.paid',
      processed: true,
    });
  });

  it('does not double-record a replayed delivery or re-arm the queued outbox row', async () => {
    await deliver('chg_wh_1');

    // Clear only the JSON-level guard so the database-level one is exercised.
    fs.rmSync(IDEMPOTENCY_FILE, { force: true });
    await deliver('chg_wh_1');

    expect(tables.Payment.rows).toHaveLength(1);
    expect(tables.Transaction.rows).toHaveLength(1);
    // Each delivery still leaves its own audit row.
    expect(tables.WebhookEvent.rows).toHaveLength(2);
    expect(tables.Order.rows[0]).toMatchObject({ status: 'Paid' });
    expect(tables.ProvisioningJob.rows).toHaveLength(1);
    expect(tables.ProvisioningJob.rows[0]).toMatchObject({ dispatchCount: 1 });
    expect(enqueueProvisioning).toHaveBeenCalledTimes(1);
  });

  it('enqueues provisioning only after the commit', async () => {
    await deliver('chg_wh_1');

    expect(transaction.mock.invocationCallOrder[0]).toBeLessThan(
      enqueueProvisioning.mock.invocationCallOrder[0]!,
    );
    expect(enqueueProvisioning).toHaveBeenCalledTimes(1);
    expect(enqueueProvisioning).toHaveBeenCalledWith({
      provisioningJobId: 1,
      orderId: ORDER_ID,
      category: 'hosting',
      dispatchCount: 1,
    });
  });

  it('rolls the whole block back when a write fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    tables.Payment.create = vi.fn(async () => {
      throw new Error('ledger unavailable');
    });

    await expect(deliver('chg_wh_1')).rejects.toThrow();

    expect(tables.Order.rows[0]).toMatchObject({
      status: 'Pending_Payment',
    });
    expect(tables.WebhookEvent.rows).toHaveLength(0);
    expect(tables.Transaction.rows).toHaveLength(0);
    expect(tables.ProvisioningJob.rows).toHaveLength(0);
    expect(enqueueProvisioning).not.toHaveBeenCalled();
  });

  it('answers 500 and enqueues nothing when the commit fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    transaction.mockRejectedValueOnce(new Error('database is locked'));

    const caught = await deliver('chg_wh_1').catch((err: unknown) => err);

    expect(caught).toBeInstanceOf(HttpException);
    expect((caught as HttpException).getStatus()).toBe(500);
    expect((caught as HttpException).message).toBe(
      'Unable to record payment confirmation.',
    );
    expect(enqueueProvisioning).not.toHaveBeenCalled();
  });

  it('propagates enqueue failure without saving idempotency; the sweeper can recover the Queued row', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    enqueueProvisioning.mockRejectedValueOnce(new Error('redis down'));

    const caught = await deliver('chg_wh_1').catch((err: unknown) => err);

    expect(caught).toBeInstanceOf(HttpException);
    expect((caught as HttpException).getStatus()).toBe(500);
    expect((caught as HttpException).message).toBe(
      'Unable to enqueue provisioning job.',
    );
    // The transaction committed the order and the outbox row.
    expect(tables.Order.rows[0]).toMatchObject({ status: 'Paid' });
    expect(tables.ProvisioningJob.rows).toHaveLength(1);
    expect(tables.ProvisioningJob.rows[0]).toMatchObject({ status: 'Queued' });
    // The idempotency store file is seeded on first read, but the failed
    // delivery must not be marked as processed.
    const storeAfterFailure = JSON.parse(
      fs.readFileSync(IDEMPOTENCY_FILE, 'utf8'),
    ) as Record<string, unknown>;
    expect(storeAfterFailure.chg_wh_1).toBeUndefined();

    // A gateway retry does not create a second outbox row or bump the dispatch.
    await deliver('chg_wh_1');
    expect(tables.ProvisioningJob.rows).toHaveLength(1);
    expect(tables.ProvisioningJob.rows[0]).toMatchObject({ dispatchCount: 1 });
    expect(enqueueProvisioning).toHaveBeenCalledTimes(1);
    const storeAfterRetry = JSON.parse(
      fs.readFileSync(IDEMPOTENCY_FILE, 'utf8'),
    ) as Record<string, unknown>;
    expect(storeAfterRetry.chg_wh_1).toBeDefined();
  });
});
