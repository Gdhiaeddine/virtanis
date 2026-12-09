import { createHmac } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';

describe('API contract', () => {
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

  it('answers { user: null } for an anonymous session', async () => {
    const res = await request(app.getHttpServer()).get('/api/auth/me');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: null });
  });

  it('validates login fields with the contract error shape', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'Email and password are required.',
    });
  });

  it('maps an unparseable JSON body to 400 { error }', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{not json');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Invalid request body.' });
  });

  it('keeps each route wording for an unparseable checkout body', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/checkout')
      .set('Content-Type', 'application/json')
      .send('{not json');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Invalid JSON payload.' });
  });

  it('rejects wrong credentials with 401', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'demo@virtanis.com', password: 'wrong-password' });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Invalid email or password.' });
  });

  it('clears the session cookie on logout', async () => {
    const res = await request(app.getHttpServer()).post('/api/auth/logout');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    const cookies = res.headers['set-cookie'];
    expect(cookies).toBeDefined();
    expect(String(cookies)).toContain('virtanis_session=');
    expect(String(cookies)).toContain('Expires=');
  });

  it('requires a session for the customer dashboard', async () => {
    const res = await request(app.getHttpServer()).get('/api/dashboard');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Unauthorized' });
  });

  it('requires a session for portal actions', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/portal/action')
      .send({ action: 'ticket.close', ticketId: 'x' });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Unauthorized' });
  });

  it('requires a staff role for the admin snapshot', async () => {
    const res = await request(app.getHttpServer()).get('/api/admin');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Unauthorized' });
  });

  it('requires credentials for internal provisioning', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/provision')
      .send({ orderId: 'VRT-1', planId: 'v-start' });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Unauthorized' });
  });

  it('rejects a missing domain query', async () => {
    const res = await request(app.getHttpServer()).get('/api/domains/check');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error:
        'Please enter a valid domain or name (e.g. mybrand or mybrand.dz).',
    });
  });

  it('serves the status page payload', async () => {
    const res = await request(app.getHttpServer()).get('/api/status');

    expect(res.status).toBe(200);
    expect(res.body.overall).toBeTruthy();
    expect(Array.isArray(res.body.nodes)).toBe(true);
    expect(Array.isArray(res.body.services)).toBe(true);
  });

  it('answers the ping probe without a session', async () => {
    const res = await request(app.getHttpServer()).get('/api/health/ping');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('serves the liveness probe without a session', async () => {
    const res = await request(app.getHttpServer()).get('/api/health/live');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  describe('Chargily webhook', () => {
    const payload = JSON.stringify({
      type: 'checkout.failed',
      data: { id: 'chg_1', amount: 1990, currency: 'DZD' },
    });

    it('answers 500 when the webhook secret is not configured', async () => {
      const previous = process.env.CHARGILY_API_KEY;
      delete process.env.CHARGILY_API_KEY;

      try {
        const res = await request(app.getHttpServer())
          .post('/api/webhooks/chargily')
          .set('Content-Type', 'application/json')
          .set('signature', 'anything')
          .send(payload);

        expect(res.status).toBe(500);
        expect(res.body).toEqual({
          error: 'Chargily webhook secret is not configured.',
        });
      } finally {
        if (previous !== undefined) process.env.CHARGILY_API_KEY = previous;
      }
    });

    it('rejects a bad signature with 403', async () => {
      process.env.CHARGILY_API_KEY = 'whsec_test';

      const res = await request(app.getHttpServer())
        .post('/api/webhooks/chargily')
        .set('Content-Type', 'application/json')
        .set('signature', 'deadbeef')
        .send(payload);

      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: 'Invalid webhook signature.' });
    });

    it('accepts a correctly signed event', async () => {
      process.env.CHARGILY_API_KEY = 'whsec_test';
      const signature = createHmac('sha256', 'whsec_test')
        .update(payload)
        .digest('hex');

      const res = await request(app.getHttpServer())
        .post('/api/webhooks/chargily')
        .set('Content-Type', 'application/json')
        .set('signature', signature)
        .send(payload);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ received: true });

      delete process.env.CHARGILY_API_KEY;
    });
  });
});
