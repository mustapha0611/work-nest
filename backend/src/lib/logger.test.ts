import { describe, expect, it, vi } from 'vitest';
import { createLogger, redactLogMeta } from './logger.js';

function createSink() {
  return {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
}

describe('createLogger', () => {
  it('drops entries below the configured level', () => {
    const sink = createSink();
    const logger = createLogger('warn', sink);

    logger.debug('ignored');
    logger.info('ignored');
    logger.warn('kept');

    expect(sink.debug).not.toHaveBeenCalled();
    expect(sink.info).not.toHaveBeenCalled();
    expect(sink.warn).toHaveBeenCalledTimes(1);
  });

  it('writes one JSON line including structured metadata', () => {
    const sink = createSink();
    const logger = createLogger('debug', sink);

    logger.error('request failed', { requestId: 'abc-123' });

    const line = (sink.error.mock.calls[0]?.[0] ?? '') as string;
    const entry = JSON.parse(line) as Record<string, unknown>;

    expect(entry).toMatchObject({
      level: 'error',
      message: 'request failed',
      requestId: 'abc-123',
    });
    expect(typeof entry.time).toBe('string');
  });

  it('redacts sensitive metadata before writing', () => {
    const sink = createSink();
    const logger = createLogger('debug', sink);

    logger.info('login', { password: 'secret', nested: { token: 'abc' } });

    const line = (sink.info.mock.calls[0]?.[0] ?? '') as string;

    expect(line).not.toContain('secret');
    expect(line).not.toContain('abc');
    expect(JSON.parse(line)).toMatchObject({
      password: '[REDACTED]',
      nested: { token: '[REDACTED]' },
    });
  });
});

describe('redactLogMeta', () => {
  it('redacts case-insensitive keys at any depth without mutating the input', () => {
    const meta = {
      Email: 'person@example.com',
      nested: { password: 'p', safe: 'kept' },
      list: [{ cookie: 'c' }, { Authorization: 'Bearer x' }],
      secretValue: 's',
    };

    expect(redactLogMeta(meta)).toEqual({
      Email: '[REDACTED]',
      nested: { password: '[REDACTED]', safe: 'kept' },
      list: [{ cookie: '[REDACTED]' }, { Authorization: '[REDACTED]' }],
      secretValue: '[REDACTED]',
    });
    expect(meta.nested.password).toBe('p');
    expect(meta.list[0]?.cookie).toBe('c');
  });

  it('stops at the depth limit instead of walking forever', () => {
    type Nested = { child?: Nested };
    const root: Nested = {};
    let cursor = root;

    for (let index = 0; index < 10; index += 1) {
      cursor.child = {};
      cursor = cursor.child;
    }

    const redacted = redactLogMeta(root);
    expect(JSON.stringify(redacted)).toContain('[TRUNCATED]');
  });
});
