import { HttpError } from '../../lib/http-error.js';
import { getPrismaClient } from '../../lib/prisma.js';
import { toProjectSummary, type ProjectSummary } from './projects.types.js';

/**
 * A hard cap on one page of projects.
 *
 * Pagination is deliberately deferred: the filter is enough for the first
 * version, and a cap keeps a pathological workspace from streaming thousands of
 * rows. A cursor belongs here once the UI actually needs it.
 */
const MAX_PROJECTS = 100;

export type ProjectStatusFilter = 'active' | 'archived' | 'all';

function statusWhere(filter: ProjectStatusFilter): { status?: 'ACTIVE' | 'ARCHIVED' } {
  if (filter === 'all') {
    return {};
  }

  return { status: filter === 'archived' ? 'ARCHIVED' : 'ACTIVE' };
}

/** An empty description is the same as no description; store one representation. */
function normalizeDescription(description: string | null): string | null {
  if (description === null) {
    return null;
  }

  return description.length === 0 ? null : description;
}

/**
 * Lists projects for a workspace the access gate already approved.
 *
 * `workspaceId` comes from `req.membership`, never from the body or query, so a
 * member cannot ask for another workspace's projects by changing a parameter.
 */
export async function listProjects(
  workspaceId: string,
  filter: ProjectStatusFilter,
): Promise<ProjectSummary[]> {
  const projects = await getPrismaClient().project.findMany({
    where: { workspaceId, ...statusWhere(filter) },
    orderBy: { createdAt: 'desc' },
    take: MAX_PROJECTS,
  });

  return projects.map(toProjectSummary);
}

export async function createProject(
  workspaceId: string,
  name: string,
  description: string | undefined,
): Promise<ProjectSummary> {
  const project = await getPrismaClient().project.create({
    data: {
      workspaceId,
      name,
      description: description === undefined ? null : normalizeDescription(description),
    },
  });

  return toProjectSummary(project);
}

/**
 * Loads one project only if it belongs to the approved workspace.
 *
 * A project id from another workspace is reported as `404 PROJECT_NOT_FOUND`,
 * exactly like an id that does not exist. Returning `403` would confirm that
 * the project exists somewhere else.
 */
export async function getProject(workspaceId: string, projectId: string): Promise<ProjectSummary> {
  const project = await getPrismaClient().project.findFirst({
    where: { id: projectId, workspaceId },
  });

  if (!project) {
    throw new HttpError(404, 'PROJECT_NOT_FOUND', 'Project not found.');
  }

  return toProjectSummary(project);
}

/**
 * Updates the editable fields of a project.
 *
 * The scoping read happens first so a cross-workspace id never reaches the
 * `update`, which only knows the primary key. There is no move endpoint, so the
 * row cannot change workspace between the read and the write.
 */
export async function updateProject(
  workspaceId: string,
  projectId: string,
  input: { name?: string | undefined; description?: string | null | undefined },
): Promise<ProjectSummary> {
  const existing = await getPrismaClient().project.findFirst({
    where: { id: projectId, workspaceId },
  });

  if (!existing) {
    throw new HttpError(404, 'PROJECT_NOT_FOUND', 'Project not found.');
  }

  const project = await getPrismaClient().project.update({
    where: { id: projectId },
    data: {
      ...(input.name === undefined ? {} : { name: input.name }),
      ...(input.description === undefined
        ? {}
        : { description: normalizeDescription(input.description) }),
    },
  });

  return toProjectSummary(project);
}

/**
 * Archives a project. Archiving twice is a no-op: the original `archivedAt` is
 * kept, so the timestamp still means "when this first left the active list".
 */
export async function archiveProject(
  workspaceId: string,
  projectId: string,
): Promise<ProjectSummary> {
  const existing = await getPrismaClient().project.findFirst({
    where: { id: projectId, workspaceId },
  });

  if (!existing) {
    throw new HttpError(404, 'PROJECT_NOT_FOUND', 'Project not found.');
  }

  if (existing.status === 'ARCHIVED') {
    return toProjectSummary(existing);
  }

  const project = await getPrismaClient().project.update({
    where: { id: projectId },
    data: { status: 'ARCHIVED', archivedAt: new Date() },
  });

  return toProjectSummary(project);
}

/** Restores an archived project to the active list; restoring an active one is a no-op. */
export async function restoreProject(
  workspaceId: string,
  projectId: string,
): Promise<ProjectSummary> {
  const existing = await getPrismaClient().project.findFirst({
    where: { id: projectId, workspaceId },
  });

  if (!existing) {
    throw new HttpError(404, 'PROJECT_NOT_FOUND', 'Project not found.');
  }

  if (existing.status === 'ACTIVE') {
    return toProjectSummary(existing);
  }

  const project = await getPrismaClient().project.update({
    where: { id: projectId },
    data: { status: 'ACTIVE', archivedAt: null },
  });

  return toProjectSummary(project);
}
