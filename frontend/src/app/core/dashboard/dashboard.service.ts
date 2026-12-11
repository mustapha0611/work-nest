import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type { WorkspaceDashboard } from './dashboard.models';

interface DashboardResponse {
  data: {
    dashboard: WorkspaceDashboard;
  };
}

/**
 * Reads the workspace dashboard.
 *
 * The workspace id is in the URL, so the server's membership gate runs before
 * the aggregation. The client never sends or trusts a role or workspace id in
 * a body.
 */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);

  get(workspaceId: string): Observable<WorkspaceDashboard> {
    return this.http
      .get<DashboardResponse>(`/api/workspaces/${encodeURIComponent(workspaceId)}/dashboard`)
      .pipe(map((response) => response.data.dashboard));
  }
}
