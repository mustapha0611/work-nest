import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/require-auth.js';
import { createRequireProject } from '../projects/project-access.js';
import { createRequireWorkspaceRole } from '../workspaces/workspace-access.js';
import { createTasksController } from './tasks.controller.js';

/**
 * Tasks are two levels deep: a workspace owns a project, a project owns tasks.
 *
 * The chain is explicit and ordered: a session, then a membership, then a
 * project scoped to that membership. Each step narrows what the next may touch,
 * so a task handler never sees an id that has not been authorised.
 *
 * `mergeParams` is required at every nested mount so `:workspaceId` and
 * `:projectId` reach the gates.
 */
export function createTasksRouter(env: Env): Router {
  const router = Router({ mergeParams: true });
  const controller = createTasksController();
  const requireAuth = createRequireAuth(env);

  const requireMember = createRequireWorkspaceRole('MEMBER');
  const requireAdmin = createRequireWorkspaceRole('ADMIN');
  const requireProject = createRequireProject();

  router.get('/', requireAuth, requireMember, requireProject, controller.list);
  router.post('/', requireAuth, requireMember, requireProject, controller.create);
  router.get('/:taskId', requireAuth, requireMember, requireProject, controller.get);
  router.patch('/:taskId', requireAuth, requireMember, requireProject, controller.update);
  // Deleting is the one destructive task action, so it needs a higher role.
  router.delete('/:taskId', requireAuth, requireAdmin, requireProject, controller.remove);

  return router;
}
