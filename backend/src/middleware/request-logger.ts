import type { RequestHandler } from 'express';
import type { Env } from '../config/env.js';
import type { Logger } from '../lib/logger.js';
import { REQUEST_ID_HEADER, resolveRequestId } from '../lib/request-id.js';

const HEALTH_PATH = '/api/health';

/**
 * Adds a correlation id and one completion log line per request.
 *
 * The id is set before routing, so validation errors, 404s and 500s carry it
 * too. The line is written on `finish`, after `req.user` exists, which is what
 * lets an authenticated request log its user id without the middleware having
 * to know anything about authentication.
 *
 * Logged: method, path without query, status, duration, address and user id.
 * Not logged: query string (it can contain a search term), body, cookies,
 * authorization headers or email. `logger` additionally redacts sensitive keys
 * as a safety net.
 */
export function createRequestLogger(env: Env, logger: Logger): RequestHandler {
  return (req, res, next) => {
    const requestId = resolveRequestId(req.get(REQUEST_ID_HEADER), env.TRUST_PROXY);

    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    const startedAt = process.hrtime.bigint();

    res.on('finish', () => {
      const [path = req.path] = req.originalUrl.split('?');

      // Liveness polling every few seconds would otherwise dominate the log and
      // hide the requests an operator actually needs. The id is still returned.
      if (path === HEALTH_PATH) {
        return;
      }

      const elapsedNs = Number(process.hrtime.bigint() - startedAt);

      logger.info('request.completed', {
        requestId,
        method: req.method,
        path,
        status: res.statusCode,
        // Two decimals are enough to spot a slow request and easier to read
        // than a float with nanosecond noise.
        durationMs: Math.round(elapsedNs / 1e4) / 100,
        ip: req.ip,
        ...(req.user === undefined ? {} : { userId: req.user.id }),
      });
    });

    next();
  };
}
