import { Router } from 'express';
import type { Env } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/require-auth.js';
import { createRequireWorkspaceRole } from './workspace-access.js';
import { createWorkspacesController } from './workspaces.controller.js';

export function createWorkspacesRouter(env: Env): Router {
  const router = Router();
  const controller = createWorkspacesController();
  const requireAuth = createRequireAuth(env);

  // Every route needs a session first, then a membership. The membership gate
  // is the single place a client-supplied `workspaceId` becomes permission.
  const requireMember = createRequireWorkspaceRole('MEMBER');
  // Adding a member uses the ADMIN gate on purpose: the service still enforces
  // the grant rule, and this exercises the gate's 403 branch for a plain MEMBER.
  const requireAdmin = createRequireWorkspaceRole('ADMIN');

  router.get('/', requireAuth, controller.list);
  router.post('/', requireAuth, controller.create);
  router.get('/:workspaceId', requireAuth, requireMember, controller.get);
  router.get('/:workspaceId/dashboard', requireAuth, requireMember, controller.getDashboard);
  router.get('/:workspaceId/members', requireAuth, requireMember, controller.listMembers);
  router.post('/:workspaceId/members', requireAuth, requireAdmin, controller.addMember);
  router.patch(
    '/:workspaceId/members/:userId',
    requireAuth,
    requireMember,
    controller.changeMemberRole,
  );
  router.delete(
    '/:workspaceId/members/:userId',
    requireAuth,
    requireMember,
    controller.removeMember,
  );

  return router;
}
