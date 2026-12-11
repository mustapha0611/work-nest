import { Router, type RequestHandler } from 'express';
import swaggerUi from 'swagger-ui-express';
import type { Env } from '../config/env.js';
import { buildOpenApiDocument } from './document.js';

/**
 * The machine-readable contract and, outside production, an interactive page.
 *
 * The JSON is always available: it is a contract, not a secret, and clients
 * need it in every environment. Swagger UI is a development tool, so the route
 * is not mounted at all in production rather than merely hidden.
 *
 * The app applies Helmet before this router. Helmet's CSP forbids the inline
 * script Swagger UI needs, so the docs route removes that one header. No other
 * route's headers change, and the route only exists outside production.
 */
export function createDocsRouter(env: Env): Router {
  const router = Router();
  const document = buildOpenApiDocument(env);

  router.get('/openapi.json', (_req, res) => {
    res.json(document);
  });

  if (env.NODE_ENV !== 'production') {
    const allowSwaggerUiScripts: RequestHandler = (_req, res, next) => {
      res.removeHeader('Content-Security-Policy');
      next();
    };

    router.use(
      '/docs',
      allowSwaggerUiScripts,
      ...swaggerUi.serve,
      swaggerUi.setup(document, { customSiteTitle: 'WorkNest API' }),
    );
  }

  return router;
}
