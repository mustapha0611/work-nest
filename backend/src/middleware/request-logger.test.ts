import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { loadEnv } from '../config/env.js';
import type { Logger } from '../lib/logger.js';
import { createRequestLogger } from './request-logger.js';

interface FakeResponse extends EventEmitter {
  statusCode: number;
  setHeader: ReturnType<typeof vi.fn>;
}

function createResponse(statusCode = 200): FakeResponse {
  const response = new EventEmitter() as FakeResponse;
  response.statusCode = statusCode;
  response.setHeader = vi.fn();
  return response;
}

function createRequest(overrides: Partial<Record<string, unknown>> = {}): Request {
  return {
    method: 'GET',
    originalUrl: '/api/workspaces?q=secret-search',
    path: '/api/workspaces',
    ip: '203.0.113.5',
    get: () => undefined,
    ...overrides,
  } as unknown as Request;
}

type MockLogger = { [Key in keyof Logger]: Mock };

function createLogger(): MockLogger {
  return {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
}

describe('createRequestLogger', () => {
  it('sets the response header and logs one line without the query string', () => {
    const logger = createLogger();
    const env = loadEnv({ NODE_ENV: 'test' });
    const response = createResponse(200);
    const next = vi.fn();

    createRequestLogger(env, logger)(createRequest(), response as unknown as Response, next);
    response.emit('finish');

    expect(next).toHaveBeenCalledOnce();
    expect(response.setHeader).toHaveBeenCalledWith('X-Request-Id', expect.any(String));

    const [message, meta] = logger.info.mock.calls[0] as [string, Record<string, unknown>];

    expect(message).toBe('request.completed');
    expect(meta).toMatchObject({
      method: 'GET',
      path: '/api/workspaces',
      status: 200,
      ip: '203.0.113.5',
    });
    expect(meta.requestId).toEqual(expect.any(String));
    expect(meta.durationMs).toEqual(expect.any(Number));
    expect(JSON.stringify(meta)).not.toContain('secret-search');
    expect(meta).not.toHaveProperty('userId');
  });

  it('logs the authenticated user id from the request', () => {
    const logger = createLogger();
    const env = loadEnv({ NODE_ENV: 'test' });
    const response = createResponse(201);
    const request = createRequest({
      user: { id: 'user-1', email: 'a@example.com', displayName: 'A', createdAt: '2026-01-01' },
    });

    createRequestLogger(env, logger)(request, response as unknown as Response, vi.fn());
    response.emit('finish');

    const [, meta] = logger.info.mock.calls[0] as [string, Record<string, unknown>];
    expect(meta.userId).toBe('user-1');
    expect(JSON.stringify(meta)).not.toContain('a@example.com');
  });

  it('does not log the healthcheck path', () => {
    const logger = createLogger();
    const env = loadEnv({ NODE_ENV: 'test' });
    const response = createResponse();
    const request = createRequest({
      originalUrl: '/api/health?probe=1',
      path: '/api/health',
    });

    createRequestLogger(env, logger)(request, response as unknown as Response, vi.fn());
    response.emit('finish');

    expect(logger.info).not.toHaveBeenCalled();
    expect(response.setHeader).toHaveBeenCalledWith('X-Request-Id', expect.any(String));
  });

  it('reuses a safe proxied id and ignores it without proxy trust', () => {
    const trustedLogger = createLogger();
    const trustedResponse = createResponse();
    const request = createRequest({ get: () => 'client-request-1234' });

    createRequestLogger(loadEnv({ NODE_ENV: 'test', TRUST_PROXY: '1' }), trustedLogger)(
      request,
      trustedResponse as unknown as Response,
      vi.fn(),
    );

    expect(trustedResponse.setHeader).toHaveBeenCalledWith('X-Request-Id', 'client-request-1234');

    const untrustedResponse = createResponse();
    createRequestLogger(loadEnv({ NODE_ENV: 'test' }), createLogger())(
      request,
      untrustedResponse as unknown as Response,
      vi.fn(),
    );

    expect(untrustedResponse.setHeader).toHaveBeenCalledWith('X-Request-Id', expect.any(String));
    expect(untrustedResponse.setHeader).not.toHaveBeenCalledWith(
      'X-Request-Id',
      'client-request-1234',
    );
  });
});
