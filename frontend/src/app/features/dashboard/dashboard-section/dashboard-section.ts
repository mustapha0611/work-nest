import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  type OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type {
  DashboardRecentTask,
  WorkspaceDashboard,
} from '../../../core/dashboard/dashboard.models';
import { DashboardService } from '../../../core/dashboard/dashboard.service';
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  type TaskPriority,
  type TaskStatus,
} from '../../../core/tasks/task.models';
import { describeWorkspaceError } from '../../../core/workspaces/workspace-errors';
import { Badge, type BadgeTone } from '../../../shared/ui/badge/badge';
import { Button } from '../../../shared/ui/button/button';

const STATUS_TONES: Record<TaskStatus, BadgeTone> = {
  TODO: 'neutral',
  IN_PROGRESS: 'info',
  DONE: 'success',
};

/** Due dates are calendar days stored at UTC midnight, so label them in UTC. */
const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * The overview at the top of a workspace page.
 *
 * It owns its request so the workspace page stays about the workspace. Every
 * number arrives already scoped and filtered by the API; the component only
 * presents it and repeats the UTC overdue rule for the per-row badge.
 */
@Component({
  selector: 'wn-dashboard-section',
  imports: [RouterLink, Badge, Button],
  templateUrl: './dashboard-section.html',
  styleUrl: './dashboard-section.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardSection implements OnInit {
  private readonly dashboardService = inject(DashboardService);

  readonly workspaceId = input.required<string>();

  protected readonly dashboard = signal<WorkspaceDashboard | null>(null);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected statusLabel(status: TaskStatus): string {
    return TASK_STATUS_LABELS[status];
  }

  protected statusTone(status: TaskStatus): BadgeTone {
    return STATUS_TONES[status];
  }

  protected priorityLabel(priority: TaskPriority): string {
    return TASK_PRIORITY_LABELS[priority];
  }

  protected dueLabel(dueDate: string): string {
    return DATE_FORMAT.format(new Date(`${dueDate}T00:00:00.000Z`));
  }

  protected isOverdue(task: DashboardRecentTask): boolean {
    return task.status !== 'DONE' && task.dueDate !== null && task.dueDate < todayUtc();
  }

  protected projectLink(task: DashboardRecentTask): string[] {
    return ['/workspaces', this.workspaceId(), 'projects', task.projectId];
  }

  protected retry(): void {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.dashboardService.get(this.workspaceId()).subscribe({
      next: (dashboard) => {
        this.dashboard.set(dashboard);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(describeWorkspaceError(error, 'detail'));
      },
    });
  }
}
