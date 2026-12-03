import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  type OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { describeTaskError } from '../../../core/tasks/task-errors';
import {
  DEFAULT_TASK_FILTER,
  isTaskPriority,
  isTaskStatus,
  TASK_PRIORITY_FILTER_OPTIONS,
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_FILTER_OPTIONS,
  TASK_STATUS_LABELS,
  TASK_STATUS_OPTIONS,
  type TaskPriority,
  type TaskPriorityFilter,
  type TaskStatus,
  type TaskStatusFilter,
  type TaskSummary,
} from '../../../core/tasks/task.models';
import { TaskService, type CreateTaskInput } from '../../../core/tasks/task.service';
import type { ProjectStatus } from '../../../core/projects/project.models';
import {
  hasWorkspaceRoleAtLeast,
  type WorkspaceMember,
  type WorkspaceRole,
} from '../../../core/workspaces/workspace.models';
import { WorkspaceService } from '../../../core/workspaces/workspace.service';
import { Badge } from '../../../shared/ui/badge/badge';
import { Button } from '../../../shared/ui/button/button';
import { SelectField, type SelectOption } from '../../../shared/ui/select-field/select-field';
import { TextField } from '../../../shared/ui/text-field/text-field';

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

/**
 * The Tasks section of a project.
 *
 * It owns its own requests and states so the project page stays about the
 * project. `callerRole` and `projectStatus` only decide which controls render;
 * the API re-checks membership, role and project state on every request.
 *
 * Members may create and update tasks. Only admins and owners see delete, and
 * an archived project renders the list read-only.
 */
@Component({
  selector: 'wn-task-list-section',
  imports: [ReactiveFormsModule, Badge, Button, SelectField, TextField],
  templateUrl: './task-list-section.html',
  styleUrl: './task-list-section.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskListSection implements OnInit {
  private readonly taskService = inject(TaskService);
  private readonly workspaceService = inject(WorkspaceService);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly workspaceId = input.required<string>();
  readonly projectId = input.required<string>();
  readonly callerRole = input.required<WorkspaceRole>();
  readonly projectStatus = input.required<ProjectStatus>();

  protected readonly tasks = signal<TaskSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadingMore = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly nextCursor = signal<string | null>(null);

  protected readonly statusFilter = signal<TaskStatusFilter>(DEFAULT_TASK_FILTER.status);
  protected readonly priorityFilter = signal(DEFAULT_TASK_FILTER.priority);
  protected readonly assigneeFilter = signal(DEFAULT_TASK_FILTER.assignee);

  protected readonly search = this.formBuilder.control('');
  private readonly searchTerm = signal('');

  protected readonly members = signal<WorkspaceMember[]>([]);

  protected readonly form = this.formBuilder.group({
    title: ['', [Validators.required]],
    description: [''],
    priority: ['MEDIUM'],
    dueDate: [''],
    assigneeId: [''],
  });
  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);
  protected readonly createError = signal<string | null>(null);

  protected readonly pendingId = signal<string | null>(null);
  protected readonly confirmingDeleteId = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);

  protected readonly statusFilterOptions: readonly SelectOption[] = TASK_STATUS_FILTER_OPTIONS;
  protected readonly priorityFilterOptions: readonly SelectOption[] = TASK_PRIORITY_FILTER_OPTIONS;
  protected readonly statusOptions: readonly SelectOption[] = TASK_STATUS_OPTIONS;
  protected readonly priorityOptions: readonly SelectOption[] = TASK_PRIORITY_OPTIONS;

  /** Any member may add or change work while the project is active. */
  protected readonly canMutate = computed(() => this.projectStatus() === 'ACTIVE');

  protected readonly canDelete = computed(
    () => this.projectStatus() === 'ACTIVE' && hasWorkspaceRoleAtLeast(this.callerRole(), 'ADMIN'),
  );

  protected readonly assigneeFilterOptions = computed<readonly SelectOption[]>(() => [
    { value: 'any', label: 'Anyone' },
    { value: 'me', label: 'Me' },
    { value: 'unassigned', label: 'Unassigned' },
    ...this.members().map((member) => ({ value: member.userId, label: member.displayName })),
  ]);

  protected readonly assigneeFormOptions = computed<readonly SelectOption[]>(() => [
    { value: '', label: 'Unassigned' },
    ...this.members().map((member) => ({ value: member.userId, label: member.displayName })),
  ]);

  protected readonly emptyMessage = computed(() => {
    if (this.projectStatus() === 'ARCHIVED' && this.tasks().length === 0) {
      return 'This project has no tasks.';
    }

    if (this.searchTerm().length > 0) {
      return 'No tasks match your search.';
    }

    const filtered =
      this.statusFilter() !== 'all' ||
      this.priorityFilter() !== 'all' ||
      this.assigneeFilter() !== 'any';

    return filtered ? 'No tasks match these filters.' : 'No tasks yet. Create the first one.';
  });

  ngOnInit(): void {
    this.search.valueChanges
      .pipe(
        debounceTime(SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((value) => {
        const term = value.trim();

        if (term === this.searchTerm()) {
          return;
        }

        this.searchTerm.set(term);
        this.load();
      });

    this.loadMembers();
    this.load();
  }

  protected setStatusFilter(value: string): void {
    if (value !== 'all' && !isTaskStatus(value)) {
      return;
    }

    const next: TaskStatusFilter = value === 'all' ? 'all' : value;

    if (next === this.statusFilter()) {
      return;
    }

    this.statusFilter.set(next);
    this.load();
  }

  protected setPriorityFilter(value: string): void {
    if (value !== 'all' && !isTaskPriority(value)) {
      return;
    }

    const next = value === 'all' ? 'all' : value;

    if (next === this.priorityFilter()) {
      return;
    }

    this.priorityFilter.set(next);
    this.load();
  }

  protected setAssigneeFilter(value: string): void {
    if (value === this.assigneeFilter()) {
      return;
    }

    this.assigneeFilter.set(value);
    this.load();
  }

  protected setFormPriority(value: string): void {
    if (isTaskPriority(value)) {
      this.form.controls.priority.setValue(value);
    }
  }

  protected setFormAssignee(value: string): void {
    this.form.controls.assigneeId.setValue(value);
  }

  protected titleError(): string | null {
    const control = this.form.controls.title;

    if (!control.touched && !this.submitted()) {
      return null;
    }

    const title = control.value.trim();

    if (title.length < 2) {
      return 'Use at least 2 characters.';
    }

    if (title.length > 200) {
      return 'Use at most 200 characters.';
    }

    return null;
  }

  protected descriptionError(): string | null {
    const control = this.form.controls.description;

    if (!control.touched && !this.submitted()) {
      return null;
    }

    return control.value.trim().length > 2000 ? 'Use at most 2000 characters.' : null;
  }

  protected createTask(): void {
    if (this.submitting() || !this.canMutate()) {
      return;
    }

    this.submitted.set(true);
    this.createError.set(null);

    const title = this.form.controls.title.value.trim();
    const description = this.form.controls.description.value.trim();
    const dueDate = this.form.controls.dueDate.value;
    const assigneeId = this.form.controls.assigneeId.value;
    const priority = this.form.controls.priority.value;

    if (title.length < 2 || title.length > 200 || description.length > 2000) {
      this.form.markAllAsTouched();
      return;
    }

    const input: CreateTaskInput = {
      title,
      priority: isTaskPriority(priority) ? priority : 'MEDIUM',
      ...(description.length > 0 ? { description } : {}),
      ...(dueDate.length > 0 ? { dueDate } : {}),
      ...(assigneeId.length > 0 ? { assigneeId } : {}),
    };

    this.submitting.set(true);

    this.taskService.create(this.workspaceId(), this.projectId(), input).subscribe({
      next: () => {
        this.submitting.set(false);
        this.submitted.set(false);
        this.form.reset({
          title: '',
          description: '',
          priority: 'MEDIUM',
          dueDate: '',
          assigneeId: '',
        });
        // A new task is TODO/MEDIUM/unassigned until edited, so clear filters
        // and the search that could hide the row the person just created.
        this.statusFilter.set('all');
        this.priorityFilter.set('all');
        this.assigneeFilter.set('any');
        this.search.setValue('', { emitEvent: false });
        this.searchTerm.set('');
        this.load();
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.createError.set(describeTaskError(error, 'create'));
      },
    });
  }

  protected changeStatus(task: TaskSummary, value: string): void {
    if (!isTaskStatus(value) || value === task.status) {
      return;
    }

    this.patchTask(task.id, { status: value });
  }

  protected changePriority(task: TaskSummary, value: string): void {
    if (!isTaskPriority(value) || value === task.priority) {
      return;
    }

    this.patchTask(task.id, { priority: value });
  }

  protected askDelete(task: TaskSummary): void {
    if (this.pendingId() !== null) {
      return;
    }

    this.confirmingDeleteId.set(task.id);
  }

  protected cancelDelete(): void {
    this.confirmingDeleteId.set(null);
  }

  protected confirmDelete(task: TaskSummary): void {
    if (this.pendingId() !== null) {
      return;
    }

    this.pendingId.set(task.id);
    this.actionError.set(null);

    this.taskService.remove(this.workspaceId(), this.projectId(), task.id).subscribe({
      next: () => {
        this.pendingId.set(null);
        this.confirmingDeleteId.set(null);
        this.reloadLoadedWindow();
      },
      error: (error: unknown) => {
        this.pendingId.set(null);
        this.confirmingDeleteId.set(null);
        this.actionError.set(describeTaskError(error, 'delete'));
      },
    });
  }

  protected statusLabel(status: TaskStatus): string {
    return TASK_STATUS_LABELS[status];
  }

  protected priorityLabel(priority: TaskPriority): string {
    return TASK_PRIORITY_LABELS[priority];
  }

  protected dueLabel(value: string): string {
    return DATE_FORMAT.format(new Date(`${value}T00:00:00.000Z`));
  }

  protected createdLabel(value: string): string {
    return DATE_FORMAT.format(new Date(value));
  }

  protected isOverdue(task: TaskSummary): boolean {
    if (task.dueDate === null || task.status === 'DONE') {
      return false;
    }

    return task.dueDate < new Date().toISOString().slice(0, 10);
  }

  protected retry(): void {
    this.load();
  }

  private patchTask(taskId: string, input: { status?: TaskStatus; priority?: TaskPriority }): void {
    if (this.pendingId() !== null) {
      return;
    }

    this.pendingId.set(taskId);
    this.actionError.set(null);

    this.taskService.update(this.workspaceId(), this.projectId(), taskId, input).subscribe({
      next: () => {
        this.pendingId.set(null);
        // Reload rather than patch locally: a changed status may no longer
        // match the active filter, and the server is the source of truth.
        this.reloadLoadedWindow();
      },
      error: (error: unknown) => {
        this.pendingId.set(null);
        this.actionError.set(describeTaskError(error, 'update'));
      },
    });
  }

  private load(): void {
    this.loadWindow(PAGE_SIZE);
  }

  protected loadMore(): void {
    const cursor = this.nextCursor();

    if (cursor === null || this.loadingMore()) {
      return;
    }

    this.loadingMore.set(true);
    this.errorMessage.set(null);

    this.taskService
      .list(this.workspaceId(), this.projectId(), {
        ...this.listFilter(),
        ...(this.searchTerm() ? { q: this.searchTerm() } : {}),
        cursor,
        limit: PAGE_SIZE,
      })
      .subscribe({
        next: (page) => {
          this.tasks.update((current) => [...current, ...page.tasks]);
          this.nextCursor.set(page.nextCursor);
          this.loadingMore.set(false);
        },
        error: (error: unknown) => {
          this.loadingMore.set(false);
          this.errorMessage.set(describeTaskError(error, 'list'));
        },
      });
  }

  private reloadLoadedWindow(): void {
    this.loadWindow(Math.min(100, Math.max(PAGE_SIZE, this.tasks().length)));
  }

  private loadWindow(limit: number): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.nextCursor.set(null);

    this.taskService
      .list(this.workspaceId(), this.projectId(), {
        ...this.listFilter(),
        ...(this.searchTerm() ? { q: this.searchTerm() } : {}),
        limit,
      })
      .subscribe({
        next: (page) => {
          this.tasks.set(page.tasks);
          this.nextCursor.set(page.nextCursor);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.errorMessage.set(describeTaskError(error, 'list'));
        },
      });
  }

  private listFilter(): {
    status: TaskStatusFilter;
    priority: TaskPriorityFilter;
    assignee: string;
  } {
    return {
      status: this.statusFilter(),
      priority: this.priorityFilter(),
      assignee: this.assigneeFilter(),
    };
  }

  /**
   * Members are needed only for the assignee choices. A failure here must not
   * hide the task list, so the select falls back to "Unassigned" and the rest
   * of the section keeps working.
   */
  private loadMembers(): void {
    this.workspaceService.getMembers(this.workspaceId()).subscribe({
      next: (members) => this.members.set(members),
      error: () => this.members.set([]),
    });
  }
}
