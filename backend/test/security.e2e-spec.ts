import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';

describe('Security E2E: Headers, SQLi, Rate Limits & Secret Exposure', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('sets Helmet security headers on responses', async () => {
    const res = await request(app.getHttpServer()).get('/api/health/ping');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['content-security-policy']).toBeTruthy();
  });

  it('handles SQL injection payloads on login and domain lookup without DB errors or bypass', async () => {
    const invalidFormatRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: "' OR '1'='1' --", password: "' OR '1'='1" });
    expect(invalidFormatRes.status).toBe(400);

    const parameterizedRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: "sqli'or'1'='1@example.dz", password: "' OR '1'='1" });
    expect(parameterizedRes.status).toBe(401);
    expect(JSON.stringify(parameterizedRes.body)).not.toMatch(/sql|syntax|sqlite|postgres|prisma/i);

    const domainRes = await request(app.getHttpServer())
      .get('/api/domains/check')
      .query({ domain: "example.dz' UNION SELECT * FROM User--" });
    expect(domainRes.status).toBe(400);
    expect(JSON.stringify(domainRes.body)).not.toMatch(/sql|syntax|sqlite|postgres|prisma/i);
  });

  it('enforces @Throttle rate limits on /api/auth/forgot-password with 429', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/forgot-password')
        .send({ email: `ratelimit-${i}@example.dz` });
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 3).every((s) => s === 200 || s === 201)).toBe(true);
    expect(statuses[3]).toBe(429);
  });

  it('does not expose secrets or stack traces in status, health, or error responses', async () => {
    process.env.AUTH_SECRET = 'super-secret-auth-key-for-test';
    const [statusRes, errRes] = await Promise.all([
      request(app.getHttpServer()).get('/api/status'),
      request(app.getHttpServer()).post('/api/auth/login').send({ email: 'x@y.dz', password: 'bad' }),
    ]);

    const combined = JSON.stringify({ status: statusRes.body, err: errRes.body });
    expect(combined).not.toContain('super-secret-auth-key-for-test');
    expect(combined).not.toMatch(/\bat\s+[A-Za-z0-9_.]+\s+\(/); // no stack traces
  });
});
