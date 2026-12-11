import { HttpErrorResponse } from '@angular/common/http';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, type Observable, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import type {
  DashboardRecentTask,
  WorkspaceDashboard,
} from '../../../core/dashboard/dashboard.models';
import { DashboardService } from '../../../core/dashboard/dashboard.service';
import { DashboardSection } from './dashboard-section';

const OVERDUE_TASK: DashboardRecentTask = {
  id: 'task-1',
  projectId: 'project-1',
  projectName: 'Website',
  title: 'Write the brief',
  status: 'TODO',
  priority: 'HIGH',
  dueDate: '2020-01-01',
  assignee: { id: 'user-1', displayName: 'Sam' },
  createdAt: '2026-12-10T09:00:00.000Z',
};

const DASHBOARD: WorkspaceDashboard = {
  projectCounts: { active: 3, archived: 2 },
  taskCounts: { todo: 4, inProgress: 1, done: 5, overdue: 1 },
  recentTasks: [OVERDUE_TASK],
};

const EMPTY: WorkspaceDashboard = {
  projectCounts: { active: 0, archived: 0 },
  taskCounts: { todo: 0, inProgress: 0, done: 0, overdue: 0 },
  recentTasks: [],
};

function httpError(status: number, body: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body, statusText: 'Error' });
}

describe('DashboardSection', () => {
  let getResult: Observable<WorkspaceDashboard>;
  let get: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    getResult = of(DASHBOARD);
    get = vi.fn(() => getResult);

    await TestBed.configureTestingModule({
      imports: [DashboardSection],
      providers: [provideRouter([]), { provide: DashboardService, useValue: { get } }],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createSection(): ComponentFixture<DashboardSection> {
    const fixture = TestBed.createComponent(DashboardSection);
    fixture.componentRef.setInput('workspaceId', 'ws-1');
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<DashboardSection>): string {
    return fixture.nativeElement.textContent as string;
  }

  function recentTasks(fixture: ComponentFixture<DashboardSection>): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.recent-task')) as HTMLElement[];
  }

  it('asks the API for the workspace id and shows the loading state first', () => {
    const subject = new Subject<WorkspaceDashboard>();
    getResult = subject;

    const fixture = createSection();

    expect(get).toHaveBeenCalledWith('ws-1');
    expect(text(fixture)).toContain('Loading dashboard…');

    subject.next(DASHBOARD);
    subject.complete();
    fixture.detectChanges();

    expect(text(fixture)).not.toContain('Loading dashboard…');
    expect(text(fixture)).toContain('Write the brief');
  });

  it('renders project and task counts in labelled cards', () => {
    const fixture = createSection();
    const content = text(fixture);

    expect(fixture.nativeElement.querySelectorAll('.stat').length).toBe(6);
    expect(content).toContain('Active projects');
    expect(content).toContain('Archived projects');
    expect(content).toContain('To do');
    expect(content).toContain('In progress');
    expect(content).toContain('Done');
    expect(content).toContain('Overdue');

    const values = Array.from(
      fixture.nativeElement.querySelectorAll('.stat__value') as NodeListOf<HTMLElement>,
    ).map((element) => element.textContent?.trim());

    expect(values).toEqual(['3', '2', '4', '1', '5', '1']);
    expect(fixture.nativeElement.querySelector('.stat--danger .stat__label').textContent).toContain(
      'Overdue',
    );
  });

  it('shows recent tasks with project, status, priority, due date, assignee and a project link', () => {
    const fixture = createSection();
    const content = text(fixture);

    expect(content).toContain('Website');
    expect(content).toContain('Write the brief');
    expect(content).toContain('To do');
    expect(content).toContain('High priority');
    expect(content).toContain('1 Jan 2020');
    expect(content).toContain('Sam');

    const link = fixture.nativeElement.querySelector('.recent-task__title') as HTMLAnchorElement;

    expect(link.getAttribute('href')).toBe('/workspaces/ws-1/projects/project-1');
  });

  it('marks only non-done tasks with a past due date as overdue', () => {
    getResult = of({
      ...DASHBOARD,
      recentTasks: [
        OVERDUE_TASK,
        { ...OVERDUE_TASK, id: 'task-2', title: 'Old but done', status: 'DONE' },
        { ...OVERDUE_TASK, id: 'task-3', title: 'Future work', dueDate: '2999-01-01' },
      ],
    });

    const fixture = createSection();
    const overdueRows = recentTasks(fixture).filter((row) => row.textContent?.includes('Overdue'));

    expect(overdueRows).toHaveLength(1);
    expect(overdueRows[0]?.textContent).toContain('Write the brief');
  });

  it('explains an empty workspace without hiding the counts', () => {
    getResult = of(EMPTY);

    const fixture = createSection();

    expect(text(fixture)).toContain('No tasks in active projects yet.');
    expect(
      (fixture.nativeElement.querySelector('.recent .state') as HTMLElement).getAttribute('role'),
    ).toBe('status');
    expect(fixture.nativeElement.querySelectorAll('.stat').length).toBe(6);
    expect(recentTasks(fixture)).toHaveLength(0);
  });

  it('retries a failed load and then renders the dashboard', () => {
    getResult = throwError(() => httpError(500));

    const fixture = createSection();

    expect(text(fixture)).toContain('The API could not complete the request. Try again.');

    getResult = of(DASHBOARD);
    const retry = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Try again');

    retry?.click();
    fixture.detectChanges();

    expect(get).toHaveBeenCalledTimes(2);
    expect(text(fixture)).toContain('Write the brief');
  });

  it('uses the same copy as the workspace page for a refused request', () => {
    getResult = throwError(() => httpError(404, { error: { code: 'WORKSPACE_NOT_FOUND' } }));

    const fixture = createSection();

    expect(text(fixture)).toContain('Workspace not found, or you no longer have access.');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });
});
