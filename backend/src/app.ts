import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Env } from './config/env.js';
import type { Logger } from './lib/logger.js';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler.js';
import { createRequestLogger } from './middleware/request-logger.js';
import { createApiRouter } from './routes/index.js';

export interface AppDependencies {
  env: Env;
  logger: Logger;
}

/**
 * Builds the Express application without binding a port.
 *
 * Keeping creation separate from listening lets tests drive the real middleware
 * stack through Supertest, with no open sockets and nothing to tear down.
 */
export function createApp({ env, logger }: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  // Must be set before anything reads `req.ip` (the login limiter does). A hop
  // count is deliberate: `true` would trust a client-supplied header as well as
  // the proxy's, which is how address spoofing starts.
  app.set('trust proxy', env.TRUST_PROXY);

  // Correlation first: the id belongs on every response, and the completion
  // line should exist even if a later middleware rejects the request.
  app.use(createRequestLogger(env, logger));
  app.use(helmet());

  // Every API response depends on who is asking, and some carry a session
  // cookie. `no-store` keeps a browser or a shared proxy from writing them to
  // disk, where another user of the machine or another tenant of the proxy
  // could read them. It is set before routing so error responses get it too.
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // A string `origin` makes the cors package advertise that origin on every
  // response, even to callers that did not send it. Comparing explicitly keeps
  // the allowlist honest and makes adding a second trusted origin obvious.
  app.use(
    cors({
      origin: (origin, callback) => {
        // Browsers omit Origin for same-origin or non-browser requests.
        const isAllowed = origin === undefined || origin === env.APP_ORIGIN;
        callback(null, isAllowed);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  // Sessions travel in a cookie. Parsing is the only thing this adds: none of
  // the cookie values are trusted until `requireAuth` has looked them up.
  app.use(cookieParser());

  app.use('/api', createApiRouter(env));

  // Order matters: unmatched routes first, then the central error handler.
  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}
