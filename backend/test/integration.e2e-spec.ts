import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Integration: Database, Redis & Monitoring probes', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
    prisma = moduleRef.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('executes a real Prisma/DB query through PrismaService', async () => {
    const row = await prisma.orm.User.select('id').first();
    expect(row === null || typeof row?.id === 'number' || typeof row?.id === 'string').toBe(true);
  });

  it('serves /api/health/ready with database and redis indicator telemetry', async () => {
    const res = await request(app.getHttpServer()).get('/api/health/ready');
    expect([200, 503]).toContain(res.status);
    expect(res.body).toHaveProperty('status');
    const details = res.body.details ?? res.body.info ?? {};
    expect(details).toHaveProperty('database');
    expect(details).toHaveProperty('redis');
  });

  it('serves /api/health with all monitoring indicators', async () => {
    const res = await request(app.getHttpServer()).get('/api/health');
    expect([200, 503]).toContain(res.status);
    expect(res.body).toHaveProperty('status');
    const details = res.body.details ?? res.body.info ?? {};
    expect(details).toHaveProperty('database');
    expect(details).toHaveProperty('redis');
    expect(details).toHaveProperty('worker');
    expect(details).toHaveProperty('email');
    expect(details).toHaveProperty('webhook');
    expect(details).toHaveProperty('providers');
  });
});
