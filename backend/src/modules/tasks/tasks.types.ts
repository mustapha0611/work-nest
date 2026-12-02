import type { TaskPriority, TaskStatus } from '../../generated/prisma/enums.js';

/** The narrow slice of a user a task embeds; never an email or a password hash. */
export interface TaskUserSummary {
  id: string;
  displayName: string;
}

/**
 * The task shape the API exposes.
 *
 * Kept separate from the database record so relation objects and future private
 * columns cannot leak by accident. Dates are serialised here rather than by the
 * driver, matching the workspace and project DTOs.
 */
export interface TaskSummary {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  assignee: TaskUserSummary | null;
  createdBy: TaskUserSummary;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

interface TaskSummaryInput {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: Date | null;
  assignee: TaskUserSummary | null;
  createdBy: TaskUserSummary;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export function toTaskSummary(input: TaskSummaryInput): TaskSummary {
  return {
    id: input.id,
    projectId: input.projectId,
    title: input.title,
    description: input.description,
    status: input.status,
    priority: input.priority,
    dueDate: input.dueDate?.toISOString().slice(0, 10) ?? null,
    assignee: input.assignee,
    createdBy: input.createdBy,
    createdAt: input.createdAt.toISOString(),
    updatedAt: input.updatedAt.toISOString(),
    deletedAt: input.deletedAt?.toISOString() ?? null,
  };
}
