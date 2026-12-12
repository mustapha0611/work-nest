import { E2E_API_PORT, E2E_DATABASE_URL, E2E_WEB_URL } from '../../e2e/env.js';

/**
 * Starts the API for the browser suite.
 *
 * The environment is set here rather than in the Playwright command so a direct
 * `npm run dev:e2e -w backend` cannot accidentally use the development database
 * or port. `process.env` wins when a caller provides a value, which is how CI
 * points the same script at the service container.
 *
 * A dynamic import is required: `server.ts` reads the environment at module
 * evaluation, so every assignment above has to run first.
 */
process.env.NODE_ENV = process.env.NODE_ENV ?? 'test';
process.env.PORT = process.env.PORT ?? E2E_API_PORT;
process.env.APP_ORIGIN = process.env.APP_ORIGIN ?? E2E_WEB_URL;
process.env.DATABASE_URL = process.env.DATABASE_URL ?? E2E_DATABASE_URL;
process.env.LOG_LEVEL = process.env.LOG_LEVEL ?? 'warn';

await import('../src/server.js');
