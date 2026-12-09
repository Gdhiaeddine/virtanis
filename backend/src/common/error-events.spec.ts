import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachErrorHandler, describeErrorEvent } from './error-events.js';

describe('describeErrorEvent', () => {
  it('surfaces the wrapped connection errors of an AggregateError', () => {
    const error = new AggregateError(
      [
        new Error('connect ECONNREFUSED ::1:6379'),
        new Error('connect ECONNREFUSED 127.0.0.1:6379'),
      ],
      '',
    );

    expect(describeErrorEvent(error)).toBe(
      'AggregateError: connect ECONNREFUSED ::1:6379; connect ECONNREFUSED 127.0.0.1:6379',
    );
  });

  it('uses the message of a plain error', () => {
    expect(describeErrorEvent(new Error('boom'))).toBe('boom');
  });

  it('falls back to the error name when the message is empty', () => {
    expect(describeErrorEvent(new Error(''))).toBe('Error');
  });

  it('stringifies values that are not errors', () => {
    expect(describeErrorEvent('Redis went away')).toBe('Redis went away');
  });
});

describe('attachErrorHandler', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('logs the first occurrence of an error', () => {
    const emitter = new EventEmitter();
    const log = vi.fn();

    attachErrorHandler(emitter, 'emitter-first', log);
    emitter.emit('error', new Error('down'));

    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('down');
  });

  it('suppresses the same error on the same emitter for a minute', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'));
    const emitter = new EventEmitter();
    const log = vi.fn();

    attachErrorHandler(emitter, 'emitter-throttled', log);
    emitter.emit('error', new Error('down'));
    emitter.emit('error', new Error('down'));
    expect(log).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date('2026-12-09T12:00:30Z'));
    emitter.emit('error', new Error('down'));
    expect(log).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date('2026-12-09T12:01:01Z'));
    emitter.emit('error', new Error('down'));
    expect(log).toHaveBeenCalledTimes(2);
  });

  it('logs again as soon as a different error arrives', () => {
    const emitter = new EventEmitter();
    const log = vi.fn();

    attachErrorHandler(emitter, 'emitter-changing', log);
    emitter.emit('error', new Error('down'));
    emitter.emit('error', new Error('still down'));

    expect(log).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenLastCalledWith('still down');
  });

  it('keeps the throttle state separate per emitter name', () => {
    const first = new EventEmitter();
    const second = new EventEmitter();
    const log = vi.fn();

    attachErrorHandler(first, 'emitter-a', log);
    attachErrorHandler(second, 'emitter-b', log);
    first.emit('error', new Error('down'));
    second.emit('error', new Error('down'));

    expect(log).toHaveBeenCalledTimes(2);
  });

  it('keeps listening after an error instead of throwing', () => {
    const emitter = new EventEmitter();
    attachErrorHandler(emitter, 'emitter-persistent', vi.fn());

    expect(() => emitter.emit('error', new Error('down'))).not.toThrow();
    expect(() => emitter.emit('error', new Error('down'))).not.toThrow();
  });
});
