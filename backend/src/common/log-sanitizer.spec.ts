import type { DestinationStream } from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import {
  REDACTED,
  errorMessageForLog,
  formatErrorForLog,
  redactSecrets,
  sanitizeErrorForLog,
  sanitizeLogValue,
} from './log-sanitizer.js';
import { createPinoLogger } from './pino-logger.js';

function captureStream(): { stream: DestinationStream; lines: string[] } {
  const lines: string[] = [];
  return {
    lines,
    stream: {
      write(line: string) {
        lines.push(line);
      },
    },
  };
}

describe('log-sanitizer', () => {
  const originalPanelKey = process.env.PANEL_API_KEY;

  afterEach(() => {
    if (originalPanelKey === undefined) delete process.env.PANEL_API_KEY;
    else process.env.PANEL_API_KEY = originalPanelKey;
  });

  it('redacts provider credential headers, form params and JSON fields', () => {
    const samples = [
      'Authorization: PVEAPIToken=root@pam!virtanis=proxmox-secret-value',
      'Authorization: Bearer cyberpanel-secret-token',
      'X-API-Key: powerdns-secret-token',
      'hash=hestia-secret-key&returncode=yes&cmd=v-list-users',
      '{"api_key":"cloudflare-secret","valueEncrypted":"gcm-ciphertext","password":"db-secret"}',
      'fetched https://admin:panel-password@panel.example.com/api',
    ];

    for (const sample of samples) {
      const redacted = redactSecrets(sample);
      expect(redacted).toContain(REDACTED);
      expect(redacted).not.toMatch(
        /proxmox-secret-value|cyberpanel-secret-token|powerdns-secret-token|hestia-secret-key|cloudflare-secret|gcm-ciphertext|db-secret|panel-password/,
      );
    }
  });

  it('redacts values of known secret environment variables', () => {
    process.env.PANEL_API_KEY = 'env-panel-secret-value';
    const redacted = redactSecrets('upstream rejected env-panel-secret-value');
    expect(redacted).toBe(`upstream rejected ${REDACTED}`);
  });

  it('leaves ordinary log messages untouched', () => {
    const messages = [
      'HTTP 401: Unauthorized',
      'DNS upsert completed for example.com',
      'Proxmox API error (502) on /nodes/dz-alg-pve01/qemu',
      'HestiaCP API error (500) on v-add-domain',
    ];
    for (const message of messages) {
      expect(redactSecrets(message)).toBe(message);
    }
  });

  it('deep-sanitizes structured log objects and arrays', () => {
    const sanitized = sanitizeLogValue({
      apiKey: 'top-secret',
      headers: {
        Authorization: 'Bearer header-secret',
        cookie: 'session=session-secret',
      },
      nested: {
        tokenSecret: 'token-secret',
        valueEncrypted: 'encrypted-secret',
        safe: 'visible',
      },
      list: ['Bearer array-secret', 'plain'],
    });

    const json = JSON.stringify(sanitized);
    expect(json).not.toMatch(
      /top-secret|header-secret|session-secret|token-secret|encrypted-secret|array-secret/,
    );
    expect(json).toContain(REDACTED);
    expect(json).toContain('visible');
  });

  it('handles circular log objects without throwing', () => {
    const value: Record<string, unknown> = { name: 'node' };
    value.self = value;
    const sanitized = sanitizeLogValue(value) as Record<string, unknown>;
    expect(sanitized.name).toBe('node');
    expect(sanitized.self).toBe('[Circular]');
  });

  it('sanitizes error messages, stacks and attached request config', () => {
    const error = Object.assign(
      new Error('Provider call failed with Bearer msg-secret'),
      {
        code: 'E_PROVIDER',
        config: {
          headers: {
            Authorization: 'Bearer config-secret',
            'X-API-Key': 'header-secret',
          },
        },
      },
    );

    const sanitized = sanitizeErrorForLog(error);
    const json = JSON.stringify(sanitized);
    expect(json).not.toMatch(/msg-secret|config-secret|header-secret/);
    expect(sanitized.code).toBe('E_PROVIDER');
    expect(formatErrorForLog(error)).not.toMatch(/msg-secret|config-secret/);
    expect(errorMessageForLog(error)).toBe(
      `Provider call failed with Bearer ${REDACTED}`,
    );
  });
});

describe('PinoLogger redaction', () => {
  it('redacts credential strings in messages and traces', () => {
    const { stream, lines } = captureStream();
    const logger = createPinoLogger(stream);

    logger.log('Authorization: Bearer message-secret');
    logger.error(
      'Provider failed: PVEAPIToken=root@pam!virtanis=deep-secret',
      'Error: X-API-Key: trace-secret',
      'ProviderContext',
    );

    const output = lines.join('\n');
    expect(output).not.toMatch(/message-secret|deep-secret|trace-secret/);
    expect(output).toContain(REDACTED);
  });

  it('redacts sensitive fields in structured objects and child bindings', () => {
    const { stream, lines } = captureStream();
    const logger = createPinoLogger(stream);

    logger.getLogger().info(
      {
        apiKey: 'object-api-key',
        headers: {
          authorization: 'Bearer header-secret',
        },
        req: {
          headers: {
            cookie: 'session=object-cookie-secret',
          },
        },
        nested: {
          tokenSecret: 'object-token-secret',
          valueEncrypted: 'object-ciphertext',
        },
        safe: 'visible',
      },
      'structured message',
    );

    logger.child({ apiKey: 'child-secret' }).log('child message');

    const output = lines.join('\n');
    expect(output).not.toMatch(
      /object-api-key|header-secret|object-cookie-secret|object-token-secret|object-ciphertext|child-secret/,
    );
    expect(output).toContain('visible');
    expect(output).toContain(REDACTED);
  });
});
