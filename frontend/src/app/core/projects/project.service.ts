import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type { ProjectStatusFilter, ProjectSummary } from './project.models';

interface ProjectListResponse {
  data: {
    projects: ProjectSummary[];
  };
}

interface ProjectResponse {
  data: {
    project: ProjectSummary;
  };
}

export interface UpdateProjectInput {
  name?: string;
  description?: string | null;
}

/**
 * HTTP access to workspace-scoped projects.
 *
 * The workspace id is always in the URL, so the server's membership gate runs
 * before any project handler. The client never sends a workspace id in a body.
 */
@Injectable({ providedIn: 'root' })
export class ProjectService {
  private readonly http = inject(HttpClient);

  list(workspaceId: string, filter: ProjectStatusFilter = 'active'): Observable<ProjectSummary[]> {
    return this.http
      .get<ProjectListResponse>(this.base(workspaceId), { params: { status: filter } })
      .pipe(map((response) => response.data.projects));
  }

  create(workspaceId: string, name: string, description?: string): Observable<ProjectSummary> {
    return this.http
      .post<ProjectResponse>(this.base(workspaceId), { name, description })
      .pipe(map((response) => response.data.project));
  }

  get(workspaceId: string, projectId: string): Observable<ProjectSummary> {
    return this.http
      .get<ProjectResponse>(this.projectUrl(workspaceId, projectId))
      .pipe(map((response) => response.data.project));
  }

  update(
    workspaceId: string,
    projectId: string,
    input: UpdateProjectInput,
  ): Observable<ProjectSummary> {
    return this.http
      .patch<ProjectResponse>(this.projectUrl(workspaceId, projectId), input)
      .pipe(map((response) => response.data.project));
  }

  archive(workspaceId: string, projectId: string): Observable<ProjectSummary> {
    return this.http
      .post<ProjectResponse>(`${this.projectUrl(workspaceId, projectId)}/archive`, {})
      .pipe(map((response) => response.data.project));
  }

  restore(workspaceId: string, projectId: string): Observable<ProjectSummary> {
    return this.http
      .post<ProjectResponse>(`${this.projectUrl(workspaceId, projectId)}/restore`, {})
      .pipe(map((response) => response.data.project));
  }

  private base(workspaceId: string): string {
    return `/api/workspaces/${encodeURIComponent(workspaceId)}/projects`;
  }

  private projectUrl(workspaceId: string, projectId: string): string {
    return `${this.base(workspaceId)}/${encodeURIComponent(projectId)}`;
  }
}
