import type { RequestHandler } from 'express';
import { HttpError } from '../../lib/http-error.js';
import { getPrismaClient } from '../../lib/prisma.js';
import { projectParamsSchema } from './projects.schemas.js';

/**
 * The single place a nested route proves the project belongs to the approved
 * workspace.
 *
 * The membership gate has already turned `workspaceId` into permission, but a
 * `projectId` from the URL is still untrusted. Loading the project with both
 * ids means a project in another workspace is indistinguishable from one that
 * does not exist, and every child handler can trust `req.project`.
 *
 * `status` is attached as well so child routes can refuse mutations on an
 * archived project without a second query.
 */
export function createRequireProject(): RequestHandler {
  return async (req, _res, next) => {
    // Defensive only: every route pairs this with the membership gate, which
    // fails closed when `req.user` is missing.
    if (!req.membership) {
      next(new Error('Project gate ran without a membership; check the router wiring.'));
      return;
    }

    const parsed = projectParamsSchema.safeParse(req.params);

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

    const project = await getPrismaClient().project.findFirst({
      where: {
        id: parsed.data.projectId,
        workspaceId: req.membership.workspaceId,
      },
      select: { id: true, workspaceId: true, status: true },
    });

    if (!project) {
      next(new HttpError(404, 'PROJECT_NOT_FOUND', 'Project not found.'));
      return;
    }

    req.project = project;
    next();
  };
}
