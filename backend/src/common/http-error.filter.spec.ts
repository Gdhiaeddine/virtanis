import {
  HttpException,
  ServiceUnavailableException,
  HttpStatus,
} from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { HttpErrorFilter } from './http-error.filter.js';
import type { PinoLogger } from './pino-logger.js';

function fakeHost(path: string, requestId = 'req-1') {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ path, requestId, headers: {} }),
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
}

function filter(): HttpErrorFilter {
  const pino = {
    getLogger: () => ({ warn: vi.fn(), error: vi.fn() }),
  } as unknown as PinoLogger;
  return new HttpErrorFilter(pino);
}

describe('HttpErrorFilter', () => {
  it('keeps the { error } contract for HttpExceptions', () => {
    const { host, status, json } = fakeHost('/api/auth/login');
    const exception = new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);

    filter().catch(exception, host);

    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith({ error: 'Unauthorized' });
  });

  it('passes a Terminus health-check result through untouched', () => {
    const { host, status, json } = fakeHost('/api/health/ready');
    const result = {
      status: 'error',
      info: { database: { status: 'up' } },
      error: { redis: { status: 'down', message: 'Redis connection failed' } },
    };
    const exception = new ServiceUnavailableException(result);

    filter().catch(exception, host);

    expect(status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith(result);
  });

  it('still flattens unexpected failures to the 500 contract shape', () => {
    const { host, status, json } = fakeHost('/api/health');
    const exception = new TypeError('Class constructor cannot be invoked');

    filter().catch(exception, host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      error: 'Internal server error',
    });
  });
});
