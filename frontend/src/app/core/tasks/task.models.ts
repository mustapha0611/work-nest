/**
 * A task's workflow state.
 *
 * Mirrors the backend `TaskStatus` enum. There is no `DELETED` value: deletion
 * is a separate `deletedAt` timestamp, so a deleted task never appears in the
 * UI at all.
 */
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';

/** Mirrors the backend `TaskPriority` enum. */
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

/** The list filters add `all`; it is a query concept, not a stored value. */
export type TaskStatusFilter = TaskStatus | 'all';
export type TaskPriorityFilter = TaskPriority | 'all';

/** The narrow user shape a task embeds. */
export interface TaskUser {
  id: string;
  displayName: string;
}

export interface TaskSummary {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  assignee: TaskUser | null;
  createdBy: TaskUser;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface TaskListFilter {
  status: TaskStatusFilter;
  priority: TaskPriorityFilter;
  /** `any`, `unassigned`, `me`, or a member id. */
  assignee: string;
}

/** One page of tasks plus the cursor for the next page, if any. */
export interface TaskPage {
  tasks: TaskSummary[];
  nextCursor: string | null;
}

/**
 * Query options for a task list. Filters default on the server, so a caller can
 * send only the values that differ from the default.
 */
export interface TaskListParams extends Partial<TaskListFilter> {
  /** Matches a task's title or description. */
  q?: string;
  cursor?: string | null;
  limit?: number;
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  DONE: 'Done',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

export const TASK_STATUS_OPTIONS = [
  { value: 'TODO', label: 'To do' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'DONE', label: 'Done' },
] as const;

export const TASK_PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'URGENT', label: 'Urgent' },
] as const;

export const TASK_STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  ...TASK_STATUS_OPTIONS,
] as const;

export const TASK_PRIORITY_FILTER_OPTIONS = [
  { value: 'all', label: 'All priorities' },
  ...TASK_PRIORITY_OPTIONS,
] as const;

const STATUSES: readonly string[] = TASK_STATUS_OPTIONS.map((option) => option.value);
const PRIORITIES: readonly string[] = TASK_PRIORITY_OPTIONS.map((option) => option.value);

/** Narrows untrusted input, such as a `<select>` value, to a known enum. */
export function isTaskStatus(value: string): value is TaskStatus {
  return STATUSES.includes(value);
}

export function isTaskPriority(value: string): value is TaskPriority {
  return PRIORITIES.includes(value);
}

export const DEFAULT_TASK_FILTER: TaskListFilter = {
  status: 'all',
  priority: 'all',
  assignee: 'any',
};
