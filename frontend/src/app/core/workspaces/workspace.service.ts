import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type { WorkspaceMember, WorkspaceRole, WorkspaceSummary } from './workspace.models';

/**
 * Envelopes are transport details.
 *
 * Kept private to the service so components depend on `WorkspaceSummary` and
 * never on `{ data: ... }`. When the envelope changes, only this file changes.
 */
interface WorkspaceListResponse {
  data: {
    workspaces: WorkspaceSummary[];
  };
}

interface WorkspaceResponse {
  data: {
    workspace: WorkspaceSummary;
  };
}

interface MemberListResponse {
  data: {
    members: WorkspaceMember[];
  };
}

interface MemberResponse {
  data: {
    member: WorkspaceMember;
  };
}

@Injectable({ providedIn: 'root' })
export class WorkspaceService {
  private readonly http = inject(HttpClient);

  /** Workspaces the signed-in user belongs to; the API does the filtering. */
  list(): Observable<WorkspaceSummary[]> {
    return this.http
      .get<WorkspaceListResponse>('/api/workspaces')
      .pipe(map((response) => response.data.workspaces));
  }

  /** Creates a workspace and makes the caller its `OWNER` (server rule). */
  create(name: string): Observable<WorkspaceSummary> {
    return this.http
      .post<WorkspaceResponse>('/api/workspaces', { name })
      .pipe(map((response) => response.data.workspace));
  }

  /** Reads one workspace; a non-member gets 404, never 403. */
  get(id: string): Observable<WorkspaceSummary> {
    return this.http
      .get<WorkspaceResponse>(this.base(id))
      .pipe(map((response) => response.data.workspace));
  }

  /** Members of a workspace, ordered by role then join date by the API. */
  getMembers(workspaceId: string): Observable<WorkspaceMember[]> {
    return this.http
      .get<MemberListResponse>(`${this.base(workspaceId)}/members`)
      .pipe(map((response) => response.data.members));
  }

  /** Adds an existing active account by email; the server enforces the grant rule. */
  addMember(workspaceId: string, email: string, role: WorkspaceRole): Observable<WorkspaceMember> {
    return this.http
      .post<MemberResponse>(`${this.base(workspaceId)}/members`, { email, role })
      .pipe(map((response) => response.data.member));
  }

  /** Changes one member's role; the server re-checks rank, grant and last-owner rules. */
  changeRole(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
  ): Observable<WorkspaceMember> {
    return this.http
      .patch<MemberResponse>(this.memberUrl(workspaceId, userId), { role })
      .pipe(map((response) => response.data.member));
  }

  /** Removes a member, or the caller when `userId` is their own. 204 has no body. */
  removeMember(workspaceId: string, userId: string): Observable<void> {
    return this.http.delete<void>(this.memberUrl(workspaceId, userId));
  }

  private base(workspaceId: string): string {
    return `/api/workspaces/${encodeURIComponent(workspaceId)}`;
  }

  private memberUrl(workspaceId: string, userId: string): string {
    return `${this.base(workspaceId)}/members/${encodeURIComponent(userId)}`;
  }
}
