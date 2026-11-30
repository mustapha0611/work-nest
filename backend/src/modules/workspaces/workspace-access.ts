import type { RequestHandler } from 'express';
import type { Role } from '../../generated/prisma/enums.js';
import { HttpError } from '../../lib/http-error.js';
import { getPrismaClient } from '../../lib/prisma.js';
import { hasRoleAtLeast } from './roles.js';
import { workspaceIdParamSchema } from './workspaces.schemas.js';

/**
 * The single place a workspace route proves the caller belongs to the workspace.
 *
 * A client-supplied `workspaceId` is an address, never proof of access: the
 * membership row is what turns it into permission. Attaching `req.membership`
 * also gives later handlers the role that was just loaded, so they do not have
 * to query the same row again.
 */
export function createRequireWorkspaceRole(minimum: Role): RequestHandler {
  return async (req, _res, next) => {
    // Defensive only: routes pair this with `requireAuth`, which always runs
    // first. Failing closed here means a future wiring mistake cannot skip the
    // membership lookup by leaving `req.user` unset.
    if (!req.user) {
      next(new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.'));
      return;
    }

    const parsed = workspaceIdParamSchema.safeParse(req.params);

    if (!parsed.success) {
      next(
        new HttpError(
          400,
          'INVALID_REQUEST',
          'The request parameters are invalid.',
          parsed.error.issues,
        ),
      );
      return;
    }

    const membership = await getPrismaClient().membership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: parsed.data.workspaceId,
          userId: req.user.id,
        },
      },
    });

    if (!membership) {
      // 404, never 403. A 403 would confirm that the id belongs to a real
      // workspace the caller merely cannot see, turning the endpoint into an
      // oracle for probing ids. A non-member must not be able to tell a hidden
      // workspace from one that does not exist.
      next(new HttpError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found.'));
      return;
    }

    if (!hasRoleAtLeast(membership.role, minimum)) {
      // The resource exists and the caller knows it; only the role is short.
      next(new HttpError(403, 'FORBIDDEN', 'You do not have permission to do that.'));
      return;
    }

    req.membership = { workspaceId: membership.workspaceId, role: membership.role };
    next();
  };
}
