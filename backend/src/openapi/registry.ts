import { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import type { Env } from '../config/env.js';
import { SESSION_SECURITY_SCHEME } from './constants.js';
import { registerAuthPaths } from './paths/auth.js';
import { registerHealthPaths } from './paths/health.js';
import { registerProjectPaths } from './paths/projects.js';
import { registerTaskPaths } from './paths/tasks.js';
import { registerWorkspacePaths } from './paths/workspaces.js';

/**
 * Builds the registry that path modules register into.
 *
 * The registry is constructed per app instance rather than as a module-level
 * singleton: the cookie name comes from configuration, and tests build apps
 * with different environments. A shared singleton would leak the first env it
 * ever saw into every later app.
 */
export function createOpenApiRegistry(env: Env): OpenAPIRegistry {
  const registry = new OpenAPIRegistry();

  // The session lives in an opaque cookie, so the scheme is an API key carried
  // in a cookie. Naming it from configuration keeps the document honest when
  // SESSION_COOKIE_NAME changes.
  registry.registerComponent('securitySchemes', SESSION_SECURITY_SCHEME, {
    type: 'apiKey',
    in: 'cookie',
    name: env.SESSION_COOKIE_NAME,
    description:
      'Opaque session token in an HttpOnly cookie. Clients never read it; the browser sends it automatically.',
  });

  // Schemas are registered by their `.meta({ id })` when an operation
  // references them, so there is no central list to keep in sync.
  registerHealthPaths(registry);
  registerAuthPaths(registry);
  registerWorkspacePaths(registry);
  registerProjectPaths(registry);
  registerTaskPaths(registry);

  return registry;
}
