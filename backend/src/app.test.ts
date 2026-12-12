import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createLogger } from './lib/logger.js';

interface HealthBody {
  data: {
    status: string;
    uptimeSeconds: number;
    timestamp: string;
  };
}

interface ErrorBody {
  error: {
    code: string;
    message: string;
  };
}

function buildApp(overrides: NodeJS.ProcessEnv = {}) {
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'error',
    APP_ORIGIN: 'http://localhost:4200',
    ...overrides,
  });

  return createApp({ env, logger: createLogger(env.LOG_LEVEL) });
}

describe('GET /api/health', () => {
  it('returns a successful health payload', async () => {
    const response = await request(buildApp()).get('/api/health');
    const body = response.body as HealthBody;

    expect(response.status).toBe(200);
    expect(body.data.status).toBe('ok');
    expect(typeof body.data.uptimeSeconds).toBe('number');
    expect(Number.isNaN(Date.parse(body.data.timestamp))).toBe(false);
  });
});

describe('unknown routes', () => {
  it('responds with the documented 404 error shape', async () => {
    const response = await request(buildApp()).get('/api/does-not-exist');
    const body = response.body as ErrorBody;

    expect(response.status).toBe(404);
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.message).toContain('/api/does-not-exist');
  });
});

describe('request parsing', () => {
  it('rejects a malformed JSON body with 400 instead of 500', async () => {
    const response = await request(buildApp())
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    const body = response.body as ErrorBody;

    expect(response.status).toBe(400);
    expect(body.error.code).toBe('INVALID_REQUEST');
  });

  it('answers an oversized body with 413 instead of 500', async () => {
    const response = await request(buildApp())
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'a@example.com', password: 'x'.repeat(200_000) }));
    const body = response.body as ErrorBody;

    expect(response.status).toBe(413);
    expect(body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('security headers', () => {
  it('sets helmet headers and hides the framework signature', async () => {
    const response = await request(buildApp()).get('/api/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('forbids caching authenticated API responses', async () => {
    const response = await request(buildApp()).get('/api/health');

    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('also forbids caching an API error response', async () => {
    const response = await request(buildApp()).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.headers['cache-control']).toBe('no-store');
  });
});

describe('CORS', () => {
  it('allows the configured frontend origin', async () => {
    const response = await request(buildApp())
      .get('/api/health')
      .set('Origin', 'http://localhost:4200');

    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:4200');
  });

  it('does not emit an allow-origin header for an unknown origin', async () => {
    const response = await request(buildApp())
      .get('/api/health')
      .set('Origin', 'http://evil.example');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('trusted proxy', () => {
  it('trusts no proxy by default', () => {
    expect(buildApp().get('trust proxy')).toBe(false);
  });

  it('applies the configured hop count', () => {
    expect(buildApp({ TRUST_PROXY: '1' }).get('trust proxy')).toBe(1);
  });
});

describe('request ids', () => {
  it('returns a generated id on a successful response', async () => {
    const response = await request(buildApp()).get('/api/health');

    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('returns an id on a 404 response too', async () => {
    const response = await request(buildApp()).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.headers['x-request-id']).toEqual(expect.any(String));
  });

  it('ignores a client-supplied id when no proxy is trusted', async () => {
    const response = await request(buildApp())
      .get('/api/health')
      .set('X-Request-Id', 'client-request-1234');

    expect(response.headers['x-request-id']).not.toBe('client-request-1234');
  });

  it('reuses a safe client id when one proxy is trusted', async () => {
    const response = await request(buildApp({ TRUST_PROXY: '1' }))
      .get('/api/health')
      .set('X-Request-Id', 'client-request-1234');

    expect(response.headers['x-request-id']).toBe('client-request-1234');
  });

  it('replaces a malformed id even when one proxy is trusted', async () => {
    const response = await request(buildApp({ TRUST_PROXY: '1' }))
      .get('/api/health')
      .set('X-Request-Id', 'bad id!');

    expect(response.headers['x-request-id']).not.toBe('bad id!');
  });
});
