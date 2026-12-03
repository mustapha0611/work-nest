import type { Request, RequestHandler } from 'express';
import { HttpError } from '../../lib/http-error.js';
import {
  createProjectSchema,
  projectListQuerySchema,
  projectParamsSchema,
  updateProjectSchema,
} from './projects.schemas.js';
import {
  archiveProject,
  createProject,
  getProject,
  listProjects,
  restoreProject,
  updateProject,
} from './projects.service.js';

export interface ProjectsController {
  list: RequestHandler;
  create: RequestHandler;
  get: RequestHandler;
  update: RequestHandler;
  archive: RequestHandler;
  restore: RequestHandler;
}

function requireMembership(req: Request): NonNullable<Request['membership']> {
  const membership = req.membership;

  if (!membership) {
    throw new Error('Project route ran without a membership; check the router wiring.');
  }

  return membership;
}

function parseProjectParams(params: unknown): { workspaceId: string; projectId: string } {
  const parsed = projectParamsSchema.safeParse(params);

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

export function createProjectsController(): ProjectsController {
  const list: RequestHandler = async (req, res) => {
    const membership = requireMembership(req);
    const parsed = projectListQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_REQUEST',
        'The request query is invalid.',
        parsed.error.issues,
      );
    }

    const page = await listProjects(membership.workspaceId, parsed.data.status, parsed.data);

    res.status(200).json({ data: { projects: page.projects, nextCursor: page.nextCursor } });
  };

  const create: RequestHandler = async (req, res) => {
    const membership = requireMembership(req);
    const parsed = createProjectSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_REQUEST',
        'The request body is invalid.',
        parsed.error.issues,
      );
    }

    const project = await createProject(
      membership.workspaceId,
      parsed.data.name,
      parsed.data.description,
    );

    res.status(201).json({ data: { project } });
  };

  const get: RequestHandler = async (req, res) => {
    const membership = requireMembership(req);
    const { projectId } = parseProjectParams(req.params);

    const project = await getProject(membership.workspaceId, projectId);

    res.status(200).json({ data: { project } });
  };

  const update: RequestHandler = async (req, res) => {
    const membership = requireMembership(req);
    const { projectId } = parseProjectParams(req.params);
    const parsed = updateProjectSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_REQUEST',
        'The request body is invalid.',
        parsed.error.issues,
      );
    }

    const project = await updateProject(membership.workspaceId, projectId, parsed.data);

    res.status(200).json({ data: { project } });
  };

  const archive: RequestHandler = async (req, res) => {
    const membership = requireMembership(req);
    const { projectId } = parseProjectParams(req.params);

    const project = await archiveProject(membership.workspaceId, projectId);

    res.status(200).json({ data: { project } });
  };

  const restore: RequestHandler = async (req, res) => {
    const membership = requireMembership(req);
    const { projectId } = parseProjectParams(req.params);

    const project = await restoreProject(membership.workspaceId, projectId);

    res.status(200).json({ data: { project } });
  };

  return { list, create, get, update, archive, restore };
}
