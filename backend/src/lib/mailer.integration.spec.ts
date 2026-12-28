import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { HealthCheckService, TerminusModule } from '@nestjs/terminus';
import { sendEmailStrict } from './mailer.js';
import { EmailHealthIndicator } from '../health/indicators/email.health.js';

describe('Email delivery & EmailHealthIndicator integration', () => {
  const originalKey = process.env.BREVO_API_KEY;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.BREVO_API_KEY;
    } else {
      process.env.BREVO_API_KEY = originalKey;
    }
    globalThis.fetch = originalFetch;
  });

  it('throws when BREVO_API_KEY is not configured', async () => {
    delete process.env.BREVO_API_KEY;
    await expect(
      sendEmailStrict({
        to: 'customer@example.dz',
        subject: 'Test',
        html: '<p>Hello</p>',
      }),
    ).rejects.toThrow('BREVO_API_KEY is not configured');
  });

  it('posts formatted transactional payload + base64 attachment to Brevo API', async () => {
    process.env.BREVO_API_KEY = 'xkeysib-test-key';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      text: async () => JSON.stringify({ messageId: '<msg-123@virtanis.net>' }),
    });
    globalThis.fetch = fetchMock as any;

    const result = await sendEmailStrict({
      to: 'customer@example.dz',
      subject: 'Invoice INV-2026-01',
      html: '<p>Your invoice is attached.</p>',
      attachments: [
        {
          filename: 'invoice.pdf',
          content: Buffer.from('%PDF-1.4'),
          contentType: 'application/pdf',
        },
      ],
    });

    expect(result).toEqual({ messageId: '<msg-123@virtanis.net>' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.headers['api-key']).toBe('xkeysib-test-key');
    const body = JSON.parse(init.body);
    expect(body.to).toEqual([{ email: 'customer@example.dz' }]);
    expect(body.attachment[0].filename).toBe('invoice.pdf');
    expect(body.attachment[0].content).toBe(Buffer.from('%PDF-1.4').toString('base64'));
  });

  it('throws on non-2xx Brevo response so BullMQ can retry', async () => {
    process.env.BREVO_API_KEY = 'xkeysib-test-key';
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      text: async () => JSON.stringify({ message: 'Rate limit exceeded' }),
    }) as any;

    await expect(
      sendEmailStrict({
        to: 'customer@example.dz',
        subject: 'Retry test',
        html: '<p>Test</p>',
      }),
    ).rejects.toThrow('Brevo delivery failed with HTTP 429');
  });

  it('reports EmailHealthIndicator up when Brevo account API responds 200', async () => {
    process.env.BREVO_API_KEY = 'xkeysib-test-key';
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
    }) as any;

    const moduleRef = await Test.createTestingModule({
      imports: [TerminusModule],
      providers: [EmailHealthIndicator],
    }).compile();
    const health = moduleRef.get(HealthCheckService);
    const indicator = moduleRef.get(EmailHealthIndicator);
    const result = await health.check([() => indicator.isHealthy('email')]);
    expect(result.status).toBe('ok');
    expect(result.details.email.status).toBe('up');
    expect(result.details.email.configured).toBe(true);
    expect(result.details.email.reachable).toBe(true);
  });
});
