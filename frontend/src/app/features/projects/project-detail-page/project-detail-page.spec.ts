import { HttpErrorResponse } from '@angular/common/http';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import type { ProjectSummary } from '../../../core/projects/project.models';
import { ProjectService } from '../../../core/projects/project.service';
import { TaskService } from '../../../core/tasks/task.service';
import type { WorkspaceSummary } from '../../../core/workspaces/workspace.models';
import { WorkspaceService } from '../../../core/workspaces/workspace.service';
import { ProjectDetailPage } from './project-detail-page';

const PROJECT: ProjectSummary = {
  id: 'project-1',
  name: 'Website redesign',
  description: 'Q1 launch',
  status: 'ACTIVE',
  archivedAt: null,
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedAt: '2026-12-03T09:00:00.000Z',
};

const WORKSPACE: WorkspaceSummary = {
  id: 'ws-1',
  name: 'Design team',
  slug: 'design-team',
  role: 'OWNER',
  memberCount: 2,
  createdAt: '2026-12-01T09:00:00.000Z',
};

function httpError(status: number, body: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body, statusText: 'Error' });
}

describe('ProjectDetailPage', () => {
  let get: ReturnType<typeof vi.fn>;

  async function configure(
    projectId: string | null = 'project-1',
    result = of(PROJECT),
  ): Promise<void> {
    get = vi.fn(() => result);

    await TestBed.configureTestingModule({
      imports: [ProjectDetailPage],
      providers: [
        provideRouter([]),
        { provide: ProjectService, useValue: { get } },
        // The page loads the workspace for the caller's role, and the tasks
        // section it renders owns its own requests.
        {
          provide: WorkspaceService,
          useValue: { get: () => of(WORKSPACE), getMembers: () => of([]) },
        },
        { provide: TaskService, useValue: { list: () => of({ tasks: [], nextCursor: null }) } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({
                workspaceId: 'ws-1',
                ...(projectId === null ? {} : { projectId }),
              }),
            },
          },
        },
      ],
    }).compileComponents();
  }

  function createPage(): ComponentFixture<ProjectDetailPage> {
    const fixture = TestBed.createComponent(ProjectDetailPage);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<ProjectDetailPage>): string {
    return fixture.nativeElement.textContent as string;
  }

  it('renders the project fields and dates', async () => {
    await configure();
    const fixture = createPage();

    expect(text(fixture)).toContain('Website redesign');
    expect(text(fixture)).toContain('Q1 launch');
    expect(text(fixture)).toContain('Active');
    expect(text(fixture)).toContain('1 Dec 2026');
    expect(get).toHaveBeenCalledWith('ws-1', 'project-1');
  });

  it('shows an archived project with its archive date', async () => {
    await configure(
      'project-1',
      of({ ...PROJECT, status: 'ARCHIVED', archivedAt: '2026-12-02T09:00:00.000Z' }),
    );
    const fixture = createPage();

    expect(text(fixture)).toContain('Archived');
    expect(text(fixture)).toContain('2 Dec 2026');
  });

  it('links back to the workspace', async () => {
    await configure();
    const fixture = createPage();

    const link = fixture.nativeElement.querySelector('.page__link') as HTMLAnchorElement;

    expect(link.getAttribute('href')).toBe('/workspaces/ws-1');
  });

  it('renders the tasks section for the loaded project', async () => {
    await configure();
    const fixture = createPage();

    expect(fixture.nativeElement.querySelector('wn-task-list-section')).not.toBeNull();
    expect(text(fixture)).toContain('Tasks');
  });

  it('shows a not-found state without a retry button', async () => {
    await configure(
      'project-1',
      throwError(() => httpError(404, { error: { code: 'PROJECT_NOT_FOUND' } })),
    );
    const fixture = createPage();

    expect(text(fixture)).toContain('Project not found');
    expect(
      Array.from(fixture.nativeElement.querySelectorAll('button')).some(
        (button) => (button as HTMLButtonElement).textContent?.trim() === 'Try again',
      ),
    ).toBe(false);
  });

  it('treats a missing route parameter as not found without calling the API', async () => {
    await configure(null);
    const fixture = createPage();

    expect(get).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('Project not found');
  });
});
