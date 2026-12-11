import type { Role, TaskPriority, TaskStatus } from '../../generated/prisma/enums.js';
import type { TaskUserSummary } from '../tasks/tasks.types.js';

/**
 * The workspace shape the API exposes.
 *
 * Kept separate from the database record so no relation object, and no future
 * private column, can leak by accident. `createdAt` is serialised here rather
 * than by the database driver.
 */
export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: Role;
  memberCount: number;
  createdAt: string;
}

interface WorkspaceSummaryInput {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
  role: Role;
  memberCount: number;
}

export function toWorkspaceSummary(input: WorkspaceSummaryInput): WorkspaceSummary {
  return {
    id: input.id,
    name: input.name,
    slug: input.slug,
    role: input.role,
    memberCount: input.memberCount,
    createdAt: input.createdAt.toISOString(),
  };
}

/**
 * One row of a workspace's member list.
 *
 * Assembled from the membership and a deliberately narrow slice of the user
 * row. The mapper takes the pieces separately, so a future `include: { user }`
 * cannot accidentally serialise `passwordHash`, sessions or other internals.
 */
export interface WorkspaceMember {
  userId: string;
  email: string;
  displayName: string;
  role: Role;
  joinedAt: string;
}

interface WorkspaceMemberInput {
  userId: string;
  email: string;
  displayName: string;
  role: Role;
  joinedAt: Date;
}

export function toWorkspaceMember(input: WorkspaceMemberInput): WorkspaceMember {
  return {
    userId: input.userId,
    email: input.email,
    displayName: input.displayName,
    role: input.role,
    joinedAt: input.joinedAt.toISOString(),
  };
}

/**
 * The dashboard's live-work counts.
 *
 * `archived` is a project count on purpose: archived projects still exist, but
 * their tasks are history and never contribute to the task numbers below.
 */
export interface DashboardProjectCounts {
  active: number;
  archived: number;
}

export interface DashboardTaskCounts {
  todo: number;
  inProgress: number;
  done: number;
  /** Non-done tasks whose due date is before today in UTC. */
  overdue: number;
}

/**
 * One row of the dashboard's recent-task list.
 *
 * The project name is embedded so the list can render without a second request
 * per row. The user relation is narrowed to the same public shape tasks use;
 * an email or a password hash has no path into this DTO.
 */
export interface DashboardRecentTask {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  assignee: TaskUserSummary | null;
  createdAt: string;
}

interface DashboardRecentTaskInput {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: Date | null;
  assignee: TaskUserSummary | null;
  createdAt: Date;
}

export function toDashboardRecentTask(input: DashboardRecentTaskInput): DashboardRecentTask {
  return {
    id: input.id,
    projectId: input.projectId,
    projectName: input.projectName,
    title: input.title,
    status: input.status,
    priority: input.priority,
    dueDate: input.dueDate?.toISOString().slice(0, 10) ?? null,
    assignee: input.assignee,
    createdAt: input.createdAt.toISOString(),
  };
}

export interface WorkspaceDashboard {
  projectCounts: DashboardProjectCounts;
  taskCounts: DashboardTaskCounts;
  recentTasks: DashboardRecentTask[];
}
