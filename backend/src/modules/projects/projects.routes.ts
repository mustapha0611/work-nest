import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/require-auth.js';
import { createRequireWorkspaceRole } from '../workspaces/workspace-access.js';
import { createProjectsController } from './projects.controller.js';

/**
 * Project routes live under a workspace, so they reuse the M5 tenancy gate.
 *
 * `mergeParams` is required: the parent mount carries `:workspaceId`, and the
 * gate reads it from `req.params`. Without it the gate would see an empty
 * object and reject every request as malformed.
 */
export function createProjectsRouter(env: Env): Router {
  const router = Router({ mergeParams: true });
  const controller = createProjectsController();
  const requireAuth = createRequireAuth(env);

  const requireMember = createRequireWorkspaceRole('MEMBER');
  const requireAdmin = createRequireWorkspaceRole('ADMIN');

  router.get('/', requireAuth, requireMember, controller.list);
  router.post('/', requireAuth, requireAdmin, controller.create);
  router.get('/:projectId', requireAuth, requireMember, controller.get);
  router.patch('/:projectId', requireAuth, requireAdmin, controller.update);
  router.post('/:projectId/archive', requireAuth, requireAdmin, controller.archive);
  router.post('/:projectId/restore', requireAuth, requireAdmin, controller.restore);

  return router;
}
