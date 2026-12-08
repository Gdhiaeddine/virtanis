import { describe, expect, it } from 'vitest';
import { PrismaModule } from './prisma.module.js';
import { PrismaService } from './prisma.service.js';
import { contract, db } from './db.js';

describe('PrismaModule', () => {
  it('exposes PrismaService so any module can inject it', () => {
    expect(PrismaModule.exports).toContain(PrismaService);
  });

  it('is global, so consumers do not need to import it themselves', () => {
    const globalMetadata = Reflect.getMetadata('__module:global__', PrismaModule);
    expect(globalMetadata).toBe(true);
  });
});

describe('PrismaService', () => {
  it('hands out the shared lazy client from db.ts', () => {
    const service = new PrismaService();
    expect(service.db).toBe(db);
  });

  it('exposes the emitted contract with its starter models', () => {
    const roots = contract.roots as Record<string, unknown>;
    expect(Object.keys(roots).sort()).toEqual(['Post', 'User']);
  });

  it('closes the client on shutdown without requiring a connection', async () => {
    await expect(new PrismaService().onModuleDestroy()).resolves.toBeUndefined();
  });
});
