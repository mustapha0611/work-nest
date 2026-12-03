import { HttpError } from '../../lib/http-error.js';
import { cursorWhere, splitPage, type PaginationQuery } from '../../lib/pagination.js';
import { getPrismaClient } from '../../lib/prisma.js';
import { toProjectSummary, type ProjectSummary } from './projects.types.js';

export type ProjectStatusFilter = 'active' | 'archived' | 'all';

export interface ProjectListPage {
  projects: ProjectSummary[];
  nextCursor: string | null;
}

function statusWhere(filter: ProjectStatusFilter): { status?: 'ACTIVE' | 'ARCHIVED' } {
  if (filter === 'all') {
    return {};
  }

  return { status: filter === 'archived' ? 'ARCHIVED' : 'ACTIVE' };
}

/**
 * Case-insensitive text search over the two human-readable columns.
 *
 * `contains` compiles to `ILIKE '%q%'`; that cannot use a btree index, which is
 * an accepted cost at this size. A trigram index is added only with evidence
 * that these lists are slow.
 */
function searchWhere(q: string | undefined): object {
  if (q === undefined) {
    return {};
  }

  return {
    OR: [
      { name: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
    ],
  };
}

/** An empty description is the same as no description; store one representation. */
function normalizeDescription(description: string | null): string | null {
  if (description === null) {
    return null;
  }

  return description.length === 0 ? null : description;
}

/**
 * Lists one page of projects for a workspace the access gate already approved.
 *
 * `workspaceId` comes from `req.membership`, never from the body or query, so a
 * member cannot ask for another workspace's projects by changing a parameter.
 * Search and the cursor only narrow that authorised set.
 */
export async function listProjects(
  workspaceId: string,
  filter: ProjectStatusFilter,
  page: PaginationQuery,
): Promise<ProjectListPage> {
  const rows = await getPrismaClient().project.findMany({
    where: {
      workspaceId,
      ...statusWhere(filter),
      ...searchWhere(page.q),
      ...cursorWhere(page.cursor),
    },
    orderBy: { id: 'desc' },
    take: page.limit + 1,
  });

  const { items, nextCursor } = splitPage(rows, page.limit);

  return { projects: items.map(toProjectSummary), nextCursor };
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
