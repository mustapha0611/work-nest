import { OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import type { Env } from '../config/env.js';
import { TAGS } from './constants.js';
import { createOpenApiRegistry } from './registry.js';

/**
 * Version of the published contract, not of the application.
 *
 * The API is pre-1.0, so additive changes do not move this number; a breaking
 * change does. The package version stays at 0.0.0 because nothing is published.
 */
export const API_VERSION = '0.1.0';

/**
 * Generates the OpenAPI 3.1 document from the registry.
 *
 * 3.1 is JSON Schema-based, which matches what Zod 4 emits. A 3.0 generator
 * would have to translate nullability into an OpenAPI-only keyword and could
 * disagree with the schema that actually validates the request.
 *
 * The server URL is relative on purpose: the document works when served by the
 * API directly and when reached through the Angular dev proxy, without baking
 * an environment-specific host into the contract.
 */
export function buildOpenApiDocument(env: Env) {
  const registry = createOpenApiRegistry(env);

  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'WorkNest API',
      version: API_VERSION,
      description:
        'Team project and task management API. Workspace-scoped endpoints require a session cookie and a membership; the server enforces every rule, so hiding a control in a client is never a security control.',
    },
    servers: [{ url: '/api', description: 'Same-origin API mount' }],
    tags: [
      { name: TAGS.health, description: 'Process liveness.' },
      { name: TAGS.auth, description: 'Sign in, sign out and the current user.' },
      { name: TAGS.workspaces, description: 'Workspaces the caller belongs to.' },
      { name: TAGS.members, description: 'Workspace membership and roles.' },
      { name: TAGS.projects, description: 'Projects inside a workspace.' },
      { name: TAGS.tasks, description: 'Tasks inside a project.' },
      { name: TAGS.dashboard, description: 'Read-only workspace overview.' },
    ],
  });
}
