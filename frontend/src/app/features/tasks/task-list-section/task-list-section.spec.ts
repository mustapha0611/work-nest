import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import type { ProjectStatus } from '../../../core/projects/project.models';
import type { TaskSummary } from '../../../core/tasks/task.models';
import { TaskService } from '../../../core/tasks/task.service';
import type { WorkspaceMember, WorkspaceRole } from '../../../core/workspaces/workspace.models';
import { WorkspaceService } from '../../../core/workspaces/workspace.service';
import { TaskListSection } from './task-list-section';

const TASK: TaskSummary = {
  id: 'task-1',
  projectId: 'project-1',
  title: 'Write the brief',
  description: 'First draft',
  status: 'TODO',
  priority: 'HIGH',
  dueDate: '2026-12-24',
  assignee: { id: 'user-2', displayName: 'Sam' },
  createdBy: { id: 'user-1', displayName: 'Alice' },
  createdAt: '2026-12-02T09:00:00.000Z',
  updatedAt: '2026-12-02T09:00:00.000Z',
  deletedAt: null,
};

const MEMBERS: WorkspaceMember[] = [
  {
    userId: 'user-1',
    email: 'alice@worknest.test',
    displayName: 'Alice',
    role: 'OWNER',
    joinedAt: '2026-12-01T09:00:00.000Z',
  },
  {
    userId: 'user-2',
    email: 'sam@worknest.test',
    displayName: 'Sam',
    role: 'MEMBER',
    joinedAt: '2026-12-01T09:00:00.000Z',
  },
];

describe('TaskListSection', () => {
  let list: ReturnType<typeof vi.fn>;
  let create: ReturnType<typeof vi.fn>;
  let update: ReturnType<typeof vi.fn>;
  let remove: ReturnType<typeof vi.fn>;
  let getMembers: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    list = vi.fn(() => of({ tasks: [TASK], nextCursor: null }));
    create = vi.fn(() => of(TASK));
    update = vi.fn(() => of(TASK));
    remove = vi.fn(() => of({ ...TASK, deletedAt: '2026-12-03T09:00:00.000Z' }));
    getMembers = vi.fn(() => of(MEMBERS));

    await TestBed.configureTestingModule({
      imports: [TaskListSection],
      providers: [
        { provide: TaskService, useValue: { list, create, update, remove } },
        { provide: WorkspaceService, useValue: { getMembers } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createSection(
    role: WorkspaceRole = 'OWNER',
    status: ProjectStatus = 'ACTIVE',
  ): ComponentFixture<TaskListSection> {
    const fixture = TestBed.createComponent(TaskListSection);
    fixture.componentRef.setInput('workspaceId', 'ws-1');
    fixture.componentRef.setInput('projectId', 'project-1');
    fixture.componentRef.setInput('callerRole', role);
    fixture.componentRef.setInput('projectStatus', status);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<TaskListSection>): string {
    return fixture.nativeElement.textContent as string;
  }

  function button(
    fixture: ComponentFixture<TaskListSection>,
    label: string,
  ): HTMLButtonElement | undefined {
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    return buttons.find((candidate) => candidate.textContent?.trim() === label);
  }

  function select(fixture: ComponentFixture<TaskListSection>, id: string): HTMLSelectElement {
    return fixture.nativeElement.querySelector(`select[id="${id}"]`) as HTMLSelectElement;
  }

  function hasButton(fixture: ComponentFixture<TaskListSection>, label: string): boolean {
    return Array.from(fixture.nativeElement.querySelectorAll('button')).some(
      (candidate) => (candidate as HTMLButtonElement).textContent?.trim() === label,
    );
  }

  it('lists a task with its status, priority, assignee and due date', () => {
    const fixture = createSection();

    expect(text(fixture)).toContain('Write the brief');
    expect(text(fixture)).toContain('First draft');
    expect(text(fixture)).toContain('To do');
    expect(text(fixture)).toContain('Sam');
    expect(text(fixture)).toContain('24 Dec 2026');
    expect(text(fixture)).toContain('1 task');
    expect(
      (fixture.nativeElement.querySelector('.tasks__count') as HTMLElement).getAttribute('role'),
    ).toBe('status');
    expect(getMembers).toHaveBeenCalledWith('ws-1');
  });

  it('flags an overdue task that is not done', () => {
    list.mockReturnValue(of({ tasks: [{ ...TASK, dueDate: '2020-01-01' }], nextCursor: null }));
    const fixture = createSection();

    expect(text(fixture)).toContain('Overdue');
  });

  it('shows the empty message and the filter-specific variant', () => {
    list.mockReturnValue(of({ tasks: [], nextCursor: null }));
    const fixture = createSection();

    expect(text(fixture)).toContain('No tasks yet. Create the first one.');
    expect(
      (fixture.nativeElement.querySelector('.state') as HTMLElement).getAttribute('role'),
    ).toBe('status');

    const status = select(fixture, 'task-filter-status');
    status.value = 'DONE';
    status.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(text(fixture)).toContain('No tasks match these filters.');
  });

  it('shows the create form to a MEMBER but no delete control', () => {
    const fixture = createSection('MEMBER');

    expect(fixture.nativeElement.querySelector('.task-form')).not.toBeNull();
    expect(button(fixture, 'Create task')).toBeTruthy();
    expect(button(fixture, 'Delete')).toBeUndefined();
    expect(select(fixture, 'task-status-task-1')).not.toBeNull();
  });

  it('shows delete to an ADMIN and soft-deletes after confirmation', () => {
    const fixture = createSection('ADMIN');

    button(fixture, 'Delete')?.click();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Delete this task?');
    expect(
      (fixture.nativeElement.querySelector('.task__confirm') as HTMLElement).getAttribute('role'),
    ).toBe('status');

    button(fixture, 'Confirm delete')?.click();
    fixture.detectChanges();

    expect(remove).toHaveBeenCalledWith('ws-1', 'project-1', 'task-1');
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('renders an archived project read-only', () => {
    const fixture = createSection('OWNER', 'ARCHIVED');

    expect(text(fixture)).toContain('This project is archived.');
    expect(fixture.nativeElement.querySelector('.task-form')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('select[id^="task-status-"]').length).toBe(0);
    expect(button(fixture, 'Delete')).toBeUndefined();
    expect(text(fixture)).toContain('Priority: High');
  });

  it('reloads with the chosen filters', () => {
    const fixture = createSection();

    const status = select(fixture, 'task-filter-status');
    status.value = 'DONE';
    status.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(list).toHaveBeenLastCalledWith('ws-1', 'project-1', {
      status: 'DONE',
      priority: 'all',
      assignee: 'any',
      limit: 20,
    });

    const priority = select(fixture, 'task-filter-priority');
    priority.value = 'URGENT';
    priority.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(list).toHaveBeenLastCalledWith('ws-1', 'project-1', {
      status: 'DONE',
      priority: 'URGENT',
      assignee: 'any',
      limit: 20,
    });
  });

  it('creates a task with trimmed values and clears the filters', () => {
    const fixture = createSection('MEMBER');
    const component = fixture.componentInstance as unknown as {
      form: {
        setValue: (value: {
          title: string;
          description: string;
          priority: string;
          dueDate: string;
          assigneeId: string;
        }) => void;
      };
    };

    component.form.setValue({
      title: '  New task  ',
      description: '  Detail  ',
      priority: 'HIGH',
      dueDate: '2026-12-31',
      assigneeId: 'user-2',
    });
    fixture.detectChanges();

    button(fixture, 'Create task')?.click();
    fixture.detectChanges();

    expect(create).toHaveBeenCalledWith('ws-1', 'project-1', {
      title: 'New task',
      priority: 'HIGH',
      description: 'Detail',
      dueDate: '2026-12-31',
      assigneeId: 'user-2',
    });
    expect(list).toHaveBeenLastCalledWith('ws-1', 'project-1', {
      status: 'all',
      priority: 'all',
      assignee: 'any',
      limit: 20,
    });
  });

  it('updates a task inline and reloads', () => {
    const fixture = createSection('MEMBER');
    const status = select(fixture, 'task-status-task-1');

    status.value = 'DONE';
    status.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(update).toHaveBeenCalledWith('ws-1', 'project-1', 'task-1', { status: 'DONE' });
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('shows an error state with a retry control', () => {
    list.mockReturnValue(throwError(() => new Error('boom')));
    const fixture = createSection();

    expect(text(fixture)).toContain('The API could not complete the request');
    expect(button(fixture, 'Try again')).toBeTruthy();
  });

  it('searches after a debounce and resets the list', () => {
    vi.useFakeTimers();

    try {
      const fixture = createSection();
      const input = fixture.nativeElement.querySelector('.tasks__search input') as HTMLInputElement;

      input.value = 'brief';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(list).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(300);
      fixture.detectChanges();

      expect(list).toHaveBeenCalledTimes(2);
      expect(list).toHaveBeenLastCalledWith('ws-1', 'project-1', {
        status: 'all',
        priority: 'all',
        assignee: 'any',
        q: 'brief',
        limit: 20,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('appends the next page and hides Load more at the end', () => {
    const second: TaskSummary = { ...TASK, id: 'task-2', title: 'Second task' };

    list
      .mockReturnValueOnce(of({ tasks: [TASK], nextCursor: 'task-1' }))
      .mockReturnValueOnce(of({ tasks: [second], nextCursor: null }));

    const fixture = createSection();

    expect(hasButton(fixture, 'Load more tasks')).toBe(true);

    button(fixture, 'Load more tasks')?.click();
    fixture.detectChanges();

    expect(list).toHaveBeenLastCalledWith('ws-1', 'project-1', {
      status: 'all',
      priority: 'all',
      assignee: 'any',
      cursor: 'task-1',
      limit: 20,
    });
    expect(text(fixture)).toContain('Write the brief');
    expect(text(fixture)).toContain('Second task');
    expect(hasButton(fixture, 'Load more tasks')).toBe(false);
  });

  it('refetches the whole loaded window after an inline update', () => {
    const firstPage = Array.from({ length: 20 }, (_, index) => ({
      ...TASK,
      id: `task-${index}`,
      title: `Task ${index}`,
    }));
    const extra = { ...TASK, id: 'task-20', title: 'Task 20' };

    list
      .mockReturnValueOnce(of({ tasks: firstPage, nextCursor: 'task-19' }))
      .mockReturnValueOnce(of({ tasks: [extra], nextCursor: null }))
      .mockReturnValueOnce(of({ tasks: [...firstPage, extra], nextCursor: null }));

    const fixture = createSection('MEMBER');

    button(fixture, 'Load more tasks')?.click();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Task 20');

    const status = select(fixture, 'task-status-task-0');
    status.value = 'DONE';
    status.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(update).toHaveBeenCalledWith('ws-1', 'project-1', 'task-0', { status: 'DONE' });
    expect(list).toHaveBeenLastCalledWith('ws-1', 'project-1', {
      status: 'all',
      priority: 'all',
      assignee: 'any',
      limit: 21,
    });
  });
});
