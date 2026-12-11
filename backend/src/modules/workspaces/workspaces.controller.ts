import type { Request, RequestHandler } from 'express';
import { HttpError } from '../../lib/http-error.js';
import {
  addMemberSchema,
  createWorkspaceSchema,
  memberParamsSchema,
  updateMemberRoleSchema,
  workspaceIdParamSchema,
} from './workspaces.schemas.js';
import {
  addWorkspaceMember,
  changeMemberRole,
  createWorkspace,
  getWorkspaceDashboard,
  getWorkspaceForMember,
  listWorkspaceMembers,
  listWorkspacesForUser,
  removeWorkspaceMember,
} from './workspaces.service.js';

export interface WorkspacesController {
  list: RequestHandler;
  create: RequestHandler;
  get: RequestHandler;
  getDashboard: RequestHandler;
  listMembers: RequestHandler;
  addMember: RequestHandler;
  changeMemberRole: RequestHandler;
  removeMember: RequestHandler;
}

/**
 * Parses the two ids from a membership path.
 *
 * The access gate already validated `workspaceId`, but `userId` has not been
 * seen before this handler. Parsing both keeps the service's arguments typed
 * and turns a malformed id into a 400 instead of a database query.
 */
function parseMemberParams(params: unknown): { workspaceId: string; userId: string } {
  const parsed = memberParamsSchema.safeParse(params);

  if (!parsed.success) {
    throw new HttpError(
      400,
      'INVALID_REQUEST',
      'The request parameters are invalid.',
      parsed.error.issues,
    );
  }

  return parsed.data;
}

/**
 * Reads the membership the access gate attached to the request.
 *
 * Reaching a workspace handler without it means the router forgot the gate, so
 * this is a server bug rather than a client mistake. A plain `Error` is logged
 * by the central handler and becomes a generic 500; an `HttpError(500)` would
 * be rendered silently, hiding the wiring problem.
 */
function requireMembership(req: Request): NonNullable<Request['membership']> {
  const membership = req.membership;

  if (!membership) {
    throw new Error('Workspace route ran without a membership; check the router wiring.');
  }

  return membership;
}

export function createWorkspacesController(): WorkspacesController {
  const list: RequestHandler = async (req, res) => {
    const user = req.user;

    if (!user) {
      throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
    }

    const workspaces = await listWorkspacesForUser(user.id);

    res.status(200).json({ data: { workspaces } });
  };

  const create: RequestHandler = async (req, res) => {
    const user = req.user;

    if (!user) {
      throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
    }

    const parsed = createWorkspaceSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_REQUEST',
        'The request body is invalid.',
        parsed.error.issues,
      );
    }

    const workspace = await createWorkspace(user.id, parsed.data.name);

    res.status(201).json({ data: { workspace } });
  };

  const get: RequestHandler = async (req, res) => {
    const user = req.user;

    if (!user) {
      throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
    }

    const membership = requireMembership(req);

    const parsed = workspaceIdParamSchema.safeParse(req.params);

    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_REQUEST',
        'The request parameters are invalid.',
        parsed.error.issues,
      );
    }

    const workspace = await getWorkspaceForMember(parsed.data.workspaceId, membership.role);

    res.status(200).json({ data: { workspace } });
  };

  const listMembers: RequestHandler = async (req, res) => {
    const membership = requireMembership(req);

    const members = await listWorkspaceMembers(membership.workspaceId);

    res.status(200).json({ data: { members } });
  };

  const getDashboard: RequestHandler = async (req, res) => {
    const membership = requireMembership(req);

    // The gate already validated the path id and proved the membership. Its
    // workspace id is the only scope the dashboard queries use.
    const dashboard = await getWorkspaceDashboard(membership.workspaceId);

    res.status(200).json({ data: { dashboard } });
  };

  const addMember: RequestHandler = async (req, res) => {
    const user = req.user;

    if (!user) {
      throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
    }

    const membership = requireMembership(req);

    // The gate already validated the path's workspace id; the body is the only
    // untrusted input left.
    const parsed = addMemberSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_REQUEST',
        'The request body is invalid.',
        parsed.error.issues,
      );
    }

    const member = await addWorkspaceMember(
      membership.role,
      membership.workspaceId,
      parsed.data.email,
      parsed.data.role,
    );

    res.status(201).json({ data: { member } });
  };

  const changeRole: RequestHandler = async (req, res) => {
    const user = req.user;

    if (!user) {
      throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
    }

    const membership = requireMembership(req);
    // Both path ids are parsed for the 400, but only the gate's workspace id is
    // used below: it is the id the membership lookup approved.
    const { userId } = parseMemberParams(req.params);
    const parsed = updateMemberRoleSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_REQUEST',
        'The request body is invalid.',
        parsed.error.issues,
      );
    }

    const member = await changeMemberRole(
      membership.role,
      user.id,
      membership.workspaceId,
      userId,
      parsed.data.role,
    );

    res.status(200).json({ data: { member } });
  };

  const removeMember: RequestHandler = async (req, res) => {
    const user = req.user;

    if (!user) {
      throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
    }

    const membership = requireMembership(req);
    const { userId } = parseMemberParams(req.params);

    await removeWorkspaceMember(membership.role, user.id, membership.workspaceId, userId);

    res.status(204).end();
  };

  return {
    list,
    create,
    get,
    getDashboard,
    listMembers,
    addMember,
    changeMemberRole: changeRole,
    removeMember,
  };
}
