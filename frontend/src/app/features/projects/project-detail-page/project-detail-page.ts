import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { describeProjectError, isProjectNotFound } from '../../../core/projects/project-errors';
import {
  PROJECT_STATUS_LABELS,
  type ProjectStatus,
  type ProjectSummary,
} from '../../../core/projects/project.models';
import { ProjectService } from '../../../core/projects/project.service';
import { type WorkspaceRole } from '../../../core/workspaces/workspace.models';
import { WorkspaceService } from '../../../core/workspaces/workspace.service';
import { Badge, type BadgeTone } from '../../../shared/ui/badge/badge';
import { Button } from '../../../shared/ui/button/button';
import { TaskListSection } from '../../tasks/task-list-section/task-list-section';

const NOT_FOUND_MESSAGE = 'Project not found, or it no longer belongs to this workspace.';

const STATUS_TONES: Record<ProjectStatus, BadgeTone> = {
  ACTIVE: 'success',
  ARCHIVED: 'neutral',
};

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/**
 * One project with its tasks.
 *
 * The project fields are read-only here; task mutations live in the tasks
 * section. The page loads the workspace alongside the project because the
 * caller's role decides whether delete controls render. The API still re-checks
 * every action.
 */
@Component({
  selector: 'wn-project-detail-page',
  imports: [RouterLink, Badge, Button, TaskListSection],
  templateUrl: './project-detail-page.html',
  styleUrl: './project-detail-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly projectService = inject(ProjectService);
  private readonly workspaceService = inject(WorkspaceService);

  protected readonly workspaceId = this.route.snapshot.paramMap.get('workspaceId');
  private readonly projectId = this.route.snapshot.paramMap.get('projectId');

  protected readonly project = signal<ProjectSummary | null>(null);
  protected readonly callerRole = signal<WorkspaceRole>('MEMBER');
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly notFound = signal(false);

  protected readonly workspaceLink = computed(() => {
    const workspaceId = this.workspaceId;
    return workspaceId ? ['/workspaces', workspaceId] : ['/'];
  });

  ngOnInit(): void {
    this.load();
  }

  protected retry(): void {
    this.load();
  }

  protected statusLabel(status: ProjectStatus): string {
    return PROJECT_STATUS_LABELS[status];
  }

  protected statusTone(status: ProjectStatus): BadgeTone {
    return STATUS_TONES[status];
  }

  protected dateLabel(value: string): string {
    return DATE_FORMAT.format(new Date(value));
  }

  private load(): void {
    const workspaceId = this.workspaceId;
    const projectId = this.projectId;

    this.loading.set(true);
    this.errorMessage.set(null);
    this.notFound.set(false);

    if (!workspaceId || !projectId) {
      this.loading.set(false);
      this.notFound.set(true);
      this.errorMessage.set(NOT_FOUND_MESSAGE);
      return;
    }

    // The role decides which task controls render, so it is loaded with the
    // project. Both requests share the same membership gate on the server.
    forkJoin({
      project: this.projectService.get(workspaceId, projectId),
      workspace: this.workspaceService.get(workspaceId),
    }).subscribe({
      next: ({ project, workspace }) => {
        this.project.set(project);
        this.callerRole.set(workspace.role);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.notFound.set(isProjectNotFound(error));
        this.errorMessage.set(describeProjectError(error, 'detail'));
      },
    });
  }
}
