import request from 'supertest';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createLogger, type Logger } from './lib/logger.js';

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

interface CapturingApp {
  app: ReturnType<typeof createApp>;
  info: Mock<Logger['info']>;
}

/**
 * Builds the real app with a recording logger.
 *
 * The completion line contains `req.ip`, so a request to a non-health route is
 * enough to observe what Express resolved the address to. The health route is
 * deliberately not logged, which is why these tests use a 404 instead.
 */
function buildAppWithLogger(overrides: NodeJS.ProcessEnv = {}): CapturingApp {
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'debug',
    APP_ORIGIN: 'http://localhost:4200',
    ...overrides,
  });
  const info = vi.fn<Logger['info']>();

  return {
    app: createApp({ env, logger: { debug: vi.fn(), info, warn: vi.fn(), error: vi.fn() } }),
    info,
  };
}

async function loggedIp({ app, info }: CapturingApp, forwardedFor: string) {
  await request(app).get('/api/does-not-exist').set('X-Forwarded-For', forwardedFor);

  // `finish` is emitted as the response flushes; yield once so the listener has
  // run before the assertion reads the captured line.
  await new Promise((resolve) => setImmediate(resolve));

  const call = info.mock.calls.find(([message]) => message === 'request.completed');
  return call?.[1]?.ip;
}

describe('proxy address trust', () => {
  it('ignores X-Forwarded-For when no proxy is trusted', async () => {
    const ip = await loggedIp(buildAppWithLogger(), '203.0.113.9');

    expect(ip).toBeDefined();
    expect(ip).not.toBe('203.0.113.9');
  });

  it('uses the address appended by the trusted proxy', async () => {
    const ip = await loggedIp(
      buildAppWithLogger({ TRUST_PROXY: '1' }),
      '198.51.100.7, 203.0.113.9',
    );

    expect(ip).toBe('203.0.113.9');
  });

  it('cannot rotate the sign-in limiter key with a spoofed header', async () => {
    // Without proxy trust the socket address is the key. Changing the header on
    // every attempt must not create fresh buckets, so the sixth attempt is still
    // the one that trips the per-account limit of five.
    const app = buildApp();

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const response = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', `203.0.113.${attempt}`)
        .send({ email: 'spoofed@example.com', password: 'not-the-password' });

      expect(response.status).toBe(401);
    }

    const blocked = await request(app)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.200')
      .send({ email: 'spoofed@example.com', password: 'not-the-password' });

    expect(blocked.status).toBe(429);
  }, 30_000);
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
