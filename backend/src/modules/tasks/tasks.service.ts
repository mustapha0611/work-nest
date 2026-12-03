import type { ProjectStatus, TaskPriority, TaskStatus } from '../../generated/prisma/enums.js';
import { HttpError } from '../../lib/http-error.js';
import { cursorWhere, splitPage, type PaginationQuery } from '../../lib/pagination.js';
import { getPrismaClient } from '../../lib/prisma.js';
import { toTaskSummary, type TaskSummary } from './tasks.types.js';

export type TaskStatusFilter = TaskStatus | 'all';
export type TaskPriorityFilter = TaskPriority | 'all';

/**
 * `any`, `unassigned`, `me`, or a user id. Kept as `string` because the query
 * schema already narrowed the value; repeating the literals here would only
 * duplicate that validation.
 */
export type TaskAssigneeFilter = string;

export interface CreateTaskInput {
  title: string;
  description?: string | undefined;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string | null | undefined;
  assigneeId?: string | null | undefined;
}

export interface UpdateTaskInput {
  title?: string | undefined;
  description?: string | null | undefined;
  status?: TaskStatus | undefined;
  priority?: TaskPriority | undefined;
  dueDate?: string | null | undefined;
  assigneeId?: string | null | undefined;
}

export interface TaskListPage {
  tasks: TaskSummary[];
  nextCursor: string | null;
}

/** The scoped project the access middleware approved. */
interface ApprovedProject {
  id: string;
  workspaceId: string;
  status: ProjectStatus;
}

/**
 * Only the fields a task needs, with the two user relations narrowed to a
 * display name. Reused by every query so list and detail can never drift.
 */
const TASK_INCLUDE = {
  assignee: { select: { id: true, displayName: true } },
  createdBy: { select: { id: true, displayName: true } },
} as const;

/** An empty description is the same as no description; store one representation. */
function normalizeDescription(description: string | null): string | null {
  if (description === null) {
    return null;
  }

  return description.length === 0 ? null : description;
}

/** A calendar day becomes UTC midnight, so it never shifts with a timezone. */
function toDueDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function statusWhere(filter: TaskStatusFilter): { status?: TaskStatus } {
  return filter === 'all' ? {} : { status: filter };
}

function priorityWhere(filter: TaskPriorityFilter): { priority?: TaskPriority } {
  return filter === 'all' ? {} : { priority: filter };
}

function assigneeWhere(
  filter: TaskAssigneeFilter,
  viewerId: string,
): { assigneeId?: string | null } {
  if (filter === 'any') {
    return {};
  }

  if (filter === 'unassigned') {
    return { assigneeId: null };
  }

  return { assigneeId: filter === 'me' ? viewerId : filter };
}

/**
 * An archived project is history, not a workspace. Its tasks stay readable so
 * the record is not lost, but no new work can be created or changed until the
 * project is restored.
 */
function assertProjectMutable(project: ApprovedProject): void {
  if (project.status === 'ARCHIVED') {
    throw new HttpError(
      409,
      'PROJECT_ARCHIVED',
      'This project is archived. Restore it before changing tasks.',
    );
  }
}

/**
 * An assignee is an authorization decision, not a free-text field.
 *
 * The id must resolve to a membership in *this* workspace and to an account
 * that is still active. Without the membership check, a member could assign
 * work to any user id in the database, leaking that the account exists and
 * creating a cross-tenant reference.
 */
async function assertAssignable(workspaceId: string, userId: string): Promise<void> {
  const membership = await getPrismaClient().membership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    include: { user: { select: { deactivatedAt: true } } },
  });

  if (!membership || membership.user.deactivatedAt !== null) {
    throw new HttpError(
      400,
      'ASSIGNEE_NOT_MEMBER',
      'That person cannot be assigned tasks in this workspace.',
    );
  }
}

/**
 * Case-insensitive search over a task's title and description.
 *
 * Combined with the scope and filters at the same `where` level, so it is an
 * AND: it can only narrow the tasks the caller may already see.
 */
function searchWhere(q: string | undefined): object {
  if (q === undefined) {
    return {};
  }

  return {
    OR: [
      { title: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
    ],
  };
}

/**
 * Lists one page of tasks for a project the access middleware already approved.
 *
 * `projectId` is trusted because it was loaded together with the caller's
 * workspace id. Filters, search and the cursor only narrow that authorised set;
 * they can never add another project's rows.
 */
export async function listTasks(
  projectId: string,
  filter: { status: TaskStatusFilter; priority: TaskPriorityFilter; assignee: TaskAssigneeFilter },
  viewerId: string,
  page: PaginationQuery,
): Promise<TaskListPage> {
  const rows = await getPrismaClient().task.findMany({
    where: {
      projectId,
      deletedAt: null,
      ...statusWhere(filter.status),
      ...priorityWhere(filter.priority),
      ...assigneeWhere(filter.assignee, viewerId),
      ...searchWhere(page.q),
      ...cursorWhere(page.cursor),
    },
    include: TASK_INCLUDE,
    orderBy: { id: 'desc' },
    take: page.limit + 1,
  });

  const { items, nextCursor } = splitPage(rows, page.limit);

  return { tasks: items.map(toTaskSummary), nextCursor };
}

export async function createTask(
  project: ApprovedProject,
  input: CreateTaskInput,
  createdById: string,
): Promise<TaskSummary> {
  assertProjectMutable(project);

  if (input.assigneeId !== undefined && input.assigneeId !== null) {
    await assertAssignable(project.workspaceId, input.assigneeId);
  }

  const task = await getPrismaClient().task.create({
    data: {
      projectId: project.id,
      title: input.title,
      description: input.description === undefined ? null : normalizeDescription(input.description),
      status: input.status,
      priority: input.priority,
      dueDate:
        input.dueDate === undefined || input.dueDate === null ? null : toDueDate(input.dueDate),
      assigneeId: input.assigneeId ?? null,
      createdById,
    },
    include: TASK_INCLUDE,
  });

  return toTaskSummary(task);
}

/**
 * Loads one task only if it belongs to the approved project and is not deleted.
 *
 * A task id from another project answers `404 TASK_NOT_FOUND`, exactly like an
 * id that does not exist. A `403` would confirm the task exists elsewhere.
 */
export async function getTask(projectId: string, taskId: string): Promise<TaskSummary> {
  const task = await getPrismaClient().task.findFirst({
    where: { id: taskId, projectId, deletedAt: null },
    include: TASK_INCLUDE,
  });

  if (!task) {
    throw new HttpError(404, 'TASK_NOT_FOUND', 'Task not found.');
  }

  return toTaskSummary(task);
}

/**
 * Updates the editable fields of a task.
 *
 * The scoped read happens first so a cross-project id never reaches `update`,
 * which only knows the primary key. There is no move-task endpoint, so the row
 * cannot change project between the read and the write.
 */
export async function updateTask(
  project: ApprovedProject,
  taskId: string,
  input: UpdateTaskInput,
): Promise<TaskSummary> {
  assertProjectMutable(project);

  const existing = await getPrismaClient().task.findFirst({
    where: { id: taskId, projectId: project.id, deletedAt: null },
  });

  if (!existing) {
    throw new HttpError(404, 'TASK_NOT_FOUND', 'Task not found.');
  }

  if (input.assigneeId !== undefined && input.assigneeId !== null) {
    await assertAssignable(project.workspaceId, input.assigneeId);
  }

  const task = await getPrismaClient().task.update({
    where: { id: taskId },
    data: {
      ...(input.title === undefined ? {} : { title: input.title }),
      ...(input.description === undefined
        ? {}
        : { description: normalizeDescription(input.description) }),
      ...(input.status === undefined ? {} : { status: input.status }),
      ...(input.priority === undefined ? {} : { priority: input.priority }),
      ...(input.dueDate === undefined
        ? {}
        : { dueDate: input.dueDate === null ? null : toDueDate(input.dueDate) }),
      ...(input.assigneeId === undefined ? {} : { assigneeId: input.assigneeId }),
    },
    include: TASK_INCLUDE,
  });

  return toTaskSummary(task);
}

/**
 * Soft-deletes a task by stamping `deletedAt`.
 *
 * The row stays for future reporting and audit; every read filters it out. A
 * second delete answers `404`, because from the API's point of view the task is
 * already gone.
 */
export async function deleteTask(project: ApprovedProject, taskId: string): Promise<TaskSummary> {
  assertProjectMutable(project);

  const existing = await getPrismaClient().task.findFirst({
    where: { id: taskId, projectId: project.id, deletedAt: null },
  });

  if (!existing) {
    throw new HttpError(404, 'TASK_NOT_FOUND', 'Task not found.');
  }

  const task = await getPrismaClient().task.update({
    where: { id: taskId },
    data: { deletedAt: new Date() },
    include: TASK_INCLUDE,
  });

  return toTaskSummary(task);
}
