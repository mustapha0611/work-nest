import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import {
  DEFAULT_TASK_FILTER,
  type TaskListFilter,
  type TaskPriority,
  type TaskStatus,
  type TaskSummary,
} from './task.models';

interface TaskListResponse {
  data: {
    tasks: TaskSummary[];
  };
}

interface TaskResponse {
  data: {
    task: TaskSummary;
  };
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string;
  assigneeId?: string;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
  assigneeId?: string | null;
}

/**
 * HTTP access to tasks inside a project.
 *
 * Both ids are always in the URL, so the server proves membership and project
 * scope before any task handler runs. The client never sends a workspace or
 * project id in a body.
 */
@Injectable({ providedIn: 'root' })
export class TaskService {
  private readonly http = inject(HttpClient);

  list(
    workspaceId: string,
    projectId: string,
    filter: TaskListFilter = DEFAULT_TASK_FILTER,
  ): Observable<TaskSummary[]> {
    return this.http
      .get<TaskListResponse>(this.base(workspaceId, projectId), {
        params: {
          status: filter.status,
          priority: filter.priority,
          assignee: filter.assignee,
        },
      })
      .pipe(map((response) => response.data.tasks));
  }

  create(workspaceId: string, projectId: string, input: CreateTaskInput): Observable<TaskSummary> {
    return this.http
      .post<TaskResponse>(this.base(workspaceId, projectId), input)
      .pipe(map((response) => response.data.task));
  }

  get(workspaceId: string, projectId: string, taskId: string): Observable<TaskSummary> {
    return this.http
      .get<TaskResponse>(this.taskUrl(workspaceId, projectId, taskId))
      .pipe(map((response) => response.data.task));
  }

  update(
    workspaceId: string,
    projectId: string,
    taskId: string,
    input: UpdateTaskInput,
  ): Observable<TaskSummary> {
    return this.http
      .patch<TaskResponse>(this.taskUrl(workspaceId, projectId, taskId), input)
      .pipe(map((response) => response.data.task));
  }

  /**
   * `remove` rather than `delete`: the endpoint soft-deletes, and the name
   * keeps it visibly different from the JavaScript operator.
   */
  remove(workspaceId: string, projectId: string, taskId: string): Observable<TaskSummary> {
    return this.http
      .delete<TaskResponse>(this.taskUrl(workspaceId, projectId, taskId))
      .pipe(map((response) => response.data.task));
  }

  private base(workspaceId: string, projectId: string): string {
    return `/api/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(
      projectId,
    )}/tasks`;
  }

  private taskUrl(workspaceId: string, projectId: string, taskId: string): string {
    return `${this.base(workspaceId, projectId)}/${encodeURIComponent(taskId)}`;
  }
}
