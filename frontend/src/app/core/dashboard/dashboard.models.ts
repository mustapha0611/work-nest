import type { TaskPriority, TaskStatus, TaskUser } from '../tasks/task.models';

/**
 * The dashboard's project counts.
 *
 * Mirrors `DashboardProjectCounts` on the API. Archived projects are counted
 * here, but their tasks are not part of any live task number.
 */
export interface DashboardProjectCounts {
  active: number;
  archived: number;
}

/** Mirrors `DashboardTaskCounts`; `overdue` is computed on the server in UTC. */
export interface DashboardTaskCounts {
  todo: number;
  inProgress: number;
  done: number;
  overdue: number;
}

/** One recent task, with the project name embedded for a single-request list. */
export interface DashboardRecentTask {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  assignee: TaskUser | null;
  createdAt: string;
}

export interface WorkspaceDashboard {
  projectCounts: DashboardProjectCounts;
  taskCounts: DashboardTaskCounts;
  recentTasks: DashboardRecentTask[];
}
