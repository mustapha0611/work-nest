import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  type OnInit,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { describeProjectError } from '../../../core/projects/project-errors';
import {
  isProjectStatusFilter,
  PROJECT_STATUS_LABELS,
  type ProjectStatus,
  type ProjectStatusFilter,
  type ProjectSummary,
} from '../../../core/projects/project.models';
import { ProjectService } from '../../../core/projects/project.service';
import type { WorkspaceRole } from '../../../core/workspaces/workspace.models';
import { Badge, type BadgeTone } from '../../../shared/ui/badge/badge';
import { Button } from '../../../shared/ui/button/button';
import { SelectField, type SelectOption } from '../../../shared/ui/select-field/select-field';
import { TextField } from '../../../shared/ui/text-field/text-field';

/** The UI mirrors the server rank only to decide what to show. */
const ROLE_RANK: Record<WorkspaceRole, number> = { MEMBER: 1, ADMIN: 2, OWNER: 3 };

const FILTER_OPTIONS: readonly SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
  { value: 'all', label: 'All' },
];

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
 * The Projects section of a workspace.
 *
 * It owns its own requests and states so the workspace page stays about the
 * workspace. `callerRole` only decides which controls render; the API re-checks
 * every mutation behind the membership gate.
 */
@Component({
  selector: 'wn-project-list-section',
  imports: [ReactiveFormsModule, RouterLink, Badge, Button, SelectField, TextField],
  templateUrl: './project-list-section.html',
  styleUrl: './project-list-section.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectListSection implements OnInit {
  private readonly projectService = inject(ProjectService);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  readonly workspaceId = input.required<string>();
  readonly callerRole = input.required<WorkspaceRole>();

  protected readonly projects = signal<ProjectSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly filter = signal<ProjectStatusFilter>('active');

  protected readonly form = this.formBuilder.group({
    name: ['', [Validators.required]],
    description: [''],
  });
  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);
  protected readonly createError = signal<string | null>(null);

  protected readonly pendingId = signal<string | null>(null);
  protected readonly confirmingId = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);

  protected readonly filterOptions = FILTER_OPTIONS;

  protected readonly canManage = computed(() => ROLE_RANK[this.callerRole()] >= ROLE_RANK.ADMIN);

  protected readonly emptyMessage = computed(() => {
    switch (this.filter()) {
      case 'archived':
        return 'No archived projects.';
      case 'all':
        return 'No projects yet. Create the first one.';
      default:
        return 'No active projects yet.';
    }
  });

  ngOnInit(): void {
    this.load();
  }

  protected setFilter(value: string): void {
    if (!isProjectStatusFilter(value) || value === this.filter()) {
      return;
    }

    this.filter.set(value);
    this.load();
  }

  protected nameError(): string | null {
    const control = this.form.controls.name;

    if (!control.touched && !this.submitted()) {
      return null;
    }

    const name = control.value.trim();

    if (name.length < 2) {
      return 'Use at least 2 characters.';
    }

    if (name.length > 80) {
      return 'Use at most 80 characters.';
    }

    return null;
  }

  protected descriptionError(): string | null {
    const control = this.form.controls.description;

    if (!control.touched && !this.submitted()) {
      return null;
    }

    return control.value.trim().length > 500 ? 'Use at most 500 characters.' : null;
  }

  protected createProject(): void {
    if (this.submitting()) {
      return;
    }

    this.submitted.set(true);
    this.createError.set(null);

    const name = this.form.controls.name.value.trim();
    const description = this.form.controls.description.value.trim();

    if (name.length < 2 || name.length > 80 || description.length > 500) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);

    this.projectService.create(this.workspaceId(), name, description || undefined).subscribe({
      next: () => {
        this.submitting.set(false);
        this.submitted.set(false);
        this.form.reset();
        // A new project is active, so show the list where it will appear.
        this.filter.set('active');
        this.load();
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.createError.set(describeProjectError(error, 'create'));
      },
    });
  }

  protected askAction(project: ProjectSummary): void {
    if (this.pendingId() !== null) {
      return;
    }

    this.confirmingId.set(project.id);
  }

  protected cancelAction(): void {
    this.confirmingId.set(null);
  }

  protected confirmAction(project: ProjectSummary): void {
    if (this.pendingId() !== null) {
      return;
    }

    this.pendingId.set(project.id);
    this.actionError.set(null);

    const request =
      project.status === 'ACTIVE'
        ? this.projectService.archive(this.workspaceId(), project.id)
        : this.projectService.restore(this.workspaceId(), project.id);

    request.subscribe({
      next: () => {
        this.pendingId.set(null);
        this.confirmingId.set(null);
        this.load();
      },
      error: (error: unknown) => {
        this.pendingId.set(null);
        this.confirmingId.set(null);
        this.actionError.set(describeProjectError(error, 'update'));
      },
    });
  }

  protected statusLabel(status: ProjectStatus): string {
    return PROJECT_STATUS_LABELS[status];
  }

  protected statusTone(status: ProjectStatus): BadgeTone {
    return STATUS_TONES[status];
  }

  protected createdLabel(createdAt: string): string {
    return DATE_FORMAT.format(new Date(createdAt));
  }

  protected retry(): void {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.projectService.list(this.workspaceId(), this.filter()).subscribe({
      next: (projects) => {
        this.projects.set(projects);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(describeProjectError(error, 'list'));
      },
    });
  }
}
