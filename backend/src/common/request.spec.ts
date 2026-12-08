import type { Request as ExpressRequest } from 'express';
import { describe, expect, it } from 'vitest';
import { getRequestOrigin } from './request.js';

function fakeRequest(
  headers: Record<string, string | string[] | undefined>,
): ExpressRequest {
  return { headers, protocol: 'http' } as ExpressRequest;
}

describe('getRequestOrigin', () => {
  it('prefers the forwarded host/proto the Next.js proxy sets', () => {
    const origin = getRequestOrigin(
      fakeRequest({
        host: 'localhost:3001',
        'x-forwarded-host': 'virtanis.net',
        'x-forwarded-proto': 'https',
      }),
    );

    expect(origin).toBe('https://virtanis.net');
  });

  it('falls back to the direct host when nothing is forwarded', () => {
    expect(getRequestOrigin(fakeRequest({ host: 'localhost:3001' }))).toBe(
      'http://localhost:3001',
    );
  });
});
