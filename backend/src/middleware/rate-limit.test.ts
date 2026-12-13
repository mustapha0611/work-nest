import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createLogger } from '../lib/logger.js';
import { createErrorHandler } from './error-handler.js';
import { createLoginRateLimiters } from './rate-limit.js';

/**
 * The limiter is tested against a stub route, not the real sign-in handler.
 *
 * The property under test lives in the key generator: which value Express
 * resolves as the client address, and whether the email is part of the bucket.
 * A stub returning 401 keeps that test independent of PostgreSQL, so the unit
 * suite stays database-free. The real login path, including these limiter
 * counters, is covered in `src/test/db/auth.db.test.ts`.
 */
function buildLimiterApp(trustProxy: false | number) {
  const app = express();

  // The same setting the real app applies in app.ts. The limiter reads `req.ip`,
  // so this must be set before the limiter runs.
  app.set('trust proxy', trustProxy);
  app.use(express.json());

  app.post('/login', ...createLoginRateLimiters(), (_req, res) => {
    // A plausible rejection that never touches a database.
    res.status(401).json({
      error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' },
    });
  });

  // The limiter delegates a refusal with next(HttpError); the same handler the
  // app uses turns it into the documented 429 body.
  app.use(createErrorHandler(createLogger('error')));

  return app;
}

function attempt(app: express.Express, email: string, forwardedFor?: string) {
  const call = request(app).post('/login').send({ email, password: 'not-the-password' });

  return forwardedFor === undefined ? call : call.set('X-Forwarded-For', forwardedFor);
}

describe('sign-in rate limiting keys', () => {
  it('cannot rotate the per-account key with a spoofed X-Forwarded-For', async () => {
    // Without proxy trust the socket address is the key. Changing the header on
    // every attempt must not create fresh buckets, so the sixth attempt for the
    // same account is still the one refused.
    const app = buildLimiterApp(false);
    const statuses: number[] = [];

    for (let attemptNumber = 1; attemptNumber <= 6; attemptNumber += 1) {
      const response = await attempt(app, 'spoofed@example.com', `203.0.113.${attemptNumber}`);
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });

  it('uses the address appended by a trusted proxy', async () => {
    // With one trusted hop, Express takes the last entry in the chain, which is
    // the one the proxy appended. The client-supplied prefix is ignored.
    const app = buildLimiterApp(1);
    const proxied = '198.51.100.7, 203.0.113.9';

    for (let attemptNumber = 1; attemptNumber <= 5; attemptNumber += 1) {
      const response = await attempt(app, 'proxied@example.com', proxied);
      expect(response.status).toBe(401);
    }

    const blocked = await attempt(app, 'proxied@example.com', proxied);
    expect(blocked.status).toBe(429);
    expect((blocked.body as { error: { code: string } }).error.code).toBe('RATE_LIMITED');

    // A different appended address is a different client, so it gets its own
    // bucket even though the account is the same.
    const otherClient = await attempt(app, 'proxied@example.com', '198.51.100.7, 203.0.113.10');
    expect(otherClient.status).toBe(401);
  });

  it('refuses one host that sprays many accounts', async () => {
    // The per-account limit is five, but every email here is new. The coarser
    // per-address limit (twenty) is what has to stop the spray.
    const app = buildLimiterApp(false);
    const statuses: number[] = [];

    for (let attemptNumber = 0; attemptNumber < 21; attemptNumber += 1) {
      const response = await attempt(app, `spray${attemptNumber}@example.com`);
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 20)).toEqual(Array<number>(20).fill(401));
    expect(statuses[20]).toBe(429);
  });
});
