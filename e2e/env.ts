/**
 * Local-only settings shared by the Playwright config and the E2E scripts.
 *
 * The URL points at a disposable database whose name ends in `_test`, never at
 * the development database. `E2E_DATABASE_URL` overrides it in CI, where the
 * PostgreSQL service container creates the database.
 */
export const E2E_API_PORT = '3100';
export const E2E_WEB_PORT = '4300';

// Bind and address the loopback address explicitly. `localhost` resolves to
// both `::1` and `127.0.0.1`; a dev server listening on only one of them makes
// a request fail intermittently with ECONNREFUSED.
export const E2E_API_URL = `http://127.0.0.1:${E2E_API_PORT}`;
export const E2E_WEB_URL = `http://127.0.0.1:${E2E_WEB_PORT}`;

export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  'postgresql://worknest:worknest_dev_only@localhost:5432/worknest_e2e_test?schema=public';
