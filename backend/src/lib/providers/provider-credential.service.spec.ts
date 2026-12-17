import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { Temporal } from 'temporal-polyfill';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { ProviderCredentialService } from './provider-credential.service.js';

type Row = Record<string, unknown>;

interface Table {
  rows: Row[];
  where(filter: Row): {
    first(): Promise<Row | null>;
    all(): Promise<Row[]>;
    update(data: Row): Promise<Row | null>;
    delete(): Promise<void>;
  };
  create(data: Row): Promise<Row>;
}

/** In-memory stand-in for the Prisma ORM surface used by the service. */
function makeTable(): Table {
  let seq = 0;
  const rows: Row[] = [];
  return {
    rows,
    where(filter) {
      const match = (row: Row) =>
        Object.entries(filter).every(([key, value]) => row[key] === value);
      return {
        first: async () => rows.find(match) ?? null,
        all: async () => rows.filter(match),
        update: async (data) => {
          const row = rows.find(match);
          if (!row) return null;
          Object.assign(row, data);
          return row;
        },
        delete: async () => {
          for (let i = rows.length - 1; i >= 0; i -= 1) {
            if (match(rows[i])) rows.splice(i, 1);
          }
        },
      };
    },
    create: async (data) => {
      const row = { id: ++seq, ...data };
      rows.push(row);
      return row;
    },
  };
}

function makeService(): { service: ProviderCredentialService; table: Table } {
  const table = makeTable();
  const prisma = { orm: { ProviderCredential: table } } as unknown as PrismaService;
  return { service: new ProviderCredentialService(prisma), table };
}

describe('ProviderCredentialService', () => {
  let service: ProviderCredentialService;
  let table: Table;

  beforeEach(() => {
    ({ service, table } = makeService());
  });

  it('stores the value encrypted and decrypts it on read', async () => {
    const record = await service.upsert({
      providerId: 1,
      name: 'api_key',
      value: 'super-secret-token',
    });

    expect(record.valueEncrypted).not.toContain('super-secret-token');
    expect(record.valueEncrypted.split('.')).toHaveLength(3);
    expect(table.rows).toHaveLength(1);

    await expect(service.getDecrypted(1, 'api_key')).resolves.toBe('super-secret-token');
  });

  it('updates an existing credential instead of creating a duplicate', async () => {
    await service.upsert({ providerId: 1, name: 'api_key', value: 'first' });
    await service.upsert({ providerId: 1, name: 'api_key', value: 'second' });

    expect(table.rows).toHaveLength(1);
    await expect(service.getDecrypted(1, 'api_key')).resolves.toBe('second');
  });

  it('uses independent ciphertext for the same plaintext', async () => {
    await service.upsert({ providerId: 1, name: 'a', value: 'same' });
    await service.upsert({ providerId: 1, name: 'b', value: 'same' });

    const [a, b] = table.rows;
    expect(a.valueEncrypted).not.toBe(b.valueEncrypted);
  });

  it('returns all active credentials for a provider', async () => {
    await service.upsert({ providerId: 1, name: 'api_key', value: 'key' });
    await service.upsert({ providerId: 1, name: 'api_secret', value: 'secret' });
    await service.upsert({ providerId: 2, name: 'api_key', value: 'other' });

    await expect(service.getAllDecrypted(1)).resolves.toEqual({
      api_key: 'key',
      api_secret: 'secret',
    });
  });

  it('ignores inactive and expired credentials', async () => {
    await service.upsert({ providerId: 1, name: 'active', value: 'yes' });
    await service.upsert({
      providerId: 1,
      name: 'expired',
      value: 'old',
      expiresAt: new Date(Date.now() - 60_000),
    });
    await service.upsert({ providerId: 1, name: 'disabled', value: 'no' });

    await service.toggleActive(1, 'disabled', false);

    await expect(service.getDecrypted(1, 'active')).resolves.toBe('yes');
    await expect(service.getDecrypted(1, 'expired')).resolves.toBeNull();
    await expect(service.getDecrypted(1, 'disabled')).resolves.toBeNull();
    await expect(service.getAllDecrypted(1)).resolves.toEqual({ active: 'yes' });
  });

  it('returns null for an unknown provider or credential name', async () => {
    await expect(service.getDecrypted(99, 'api_key')).resolves.toBeNull();
  });

  it('deletes a credential by provider and name', async () => {
    await service.upsert({ providerId: 1, name: 'api_key', value: 'key' });
    await service.delete(1, 'api_key');

    expect(table.rows).toHaveLength(0);
    await expect(service.getDecrypted(1, 'api_key')).resolves.toBeNull();
  });

  it('throws when toggling a credential that does not exist', async () => {
    await expect(service.toggleActive(1, 'missing', false)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('stores expiry as a Temporal instant', async () => {
    const expires = new Date(Date.now() + 60_000);
    const record = await service.upsert({
      providerId: 1,
      name: 'api_key',
      value: 'key',
      expiresAt: expires,
    });

    expect(record.expiresAt).toBeInstanceOf(Temporal.Instant);
    await expect(service.getDecrypted(1, 'api_key')).resolves.toBe('key');
  });
});
