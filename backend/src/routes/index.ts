import { Router } from 'express';
import type { Env } from '../config/env.js';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import { healthRouter } from '../modules/health/health.routes.js';
import { createProjectsRouter } from '../modules/projects/projects.routes.js';
import { createTasksRouter } from '../modules/tasks/tasks.routes.js';
import { createWorkspacesRouter } from '../modules/workspaces/workspaces.routes.js';
import { createDocsRouter } from '../openapi/docs-router.js';

/**
 * Everything mounted here is served under `/api`.
 *
 * A factory rather than a module-level router, because the auth router needs
 * configuration (cookie name, session lifetime) and this project injects
 * configuration instead of reading it from module-level singletons.
 */
export function createApiRouter(env: Env): Router {
  const router = Router();

  // The contract and its development UI. They own `/openapi.json` and `/docs`,
  // so they cannot collide with a module route.
  router.use(createDocsRouter(env));

  router.use('/health', healthRouter);
  router.use('/auth', createAuthRouter(env));
  // Tasks are nested under a project, which is nested under a workspace. The
  // deeper mount is registered first so the longer path wins.
  router.use('/workspaces/:workspaceId/projects/:projectId/tasks', createTasksRouter(env));
  // Projects are nested under a workspace so the tenancy gate can approve the
  // `:workspaceId` before any project handler runs.
  router.use('/workspaces/:workspaceId/projects', createProjectsRouter(env));
  router.use('/workspaces', createWorkspacesRouter(env));

  return router;
}
