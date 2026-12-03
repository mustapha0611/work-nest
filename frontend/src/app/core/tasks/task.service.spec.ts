import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { describeTaskError, isTaskNotFound } from './task-errors';
import type { TaskSummary } from './task.models';
import { TaskService } from './task.service';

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

function httpError(status: number, body: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body, statusText: 'Error' });
}

describe('TaskService', () => {
  let service: TaskService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(TaskService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('lists tasks with the default filters and unwraps the envelope', async () => {
    const result = firstValueFrom(service.list('ws-1', 'project-1'));

    const request = httpMock.expectOne(
      (candidate) =>
        candidate.url === '/api/workspaces/ws-1/projects/project-1/tasks' &&
        candidate.params.get('status') === 'all' &&
        candidate.params.get('priority') === 'all' &&
        candidate.params.get('assignee') === 'any' &&
        !candidate.params.has('q'),
    );

    expect(request.request.method).toBe('GET');
    request.flush({ data: { tasks: [TASK], nextCursor: null } });

    await expect(result).resolves.toEqual({ tasks: [TASK], nextCursor: null });
  });

  it('sends the chosen filters', async () => {
    const result = firstValueFrom(
      service.list('ws-1', 'project-1', { status: 'DONE', priority: 'LOW', assignee: 'me' }),
    );

    const request = httpMock.expectOne(
      (candidate) =>
        candidate.url === '/api/workspaces/ws-1/projects/project-1/tasks' &&
        candidate.params.get('status') === 'DONE' &&
        candidate.params.get('priority') === 'LOW' &&
        candidate.params.get('assignee') === 'me',
    );

    request.flush({ data: { tasks: [], nextCursor: null } });

    await expect(result).resolves.toEqual({ tasks: [], nextCursor: null });
  });

  it('sends a search, cursor and page size when given', async () => {
    const result = firstValueFrom(
      service.list('ws-1', 'project-1', {
        q: 'brief',
        cursor: 'task-9',
        limit: 5,
      }),
    );

    const request = httpMock.expectOne(
      (candidate) =>
        candidate.url === '/api/workspaces/ws-1/projects/project-1/tasks' &&
        candidate.params.get('q') === 'brief' &&
        candidate.params.get('cursor') === 'task-9' &&
        candidate.params.get('limit') === '5',
    );

    request.flush({ data: { tasks: [TASK], nextCursor: 'task-1' } });

    await expect(result).resolves.toEqual({ tasks: [TASK], nextCursor: 'task-1' });
  });

  it('creates a task with the given fields', async () => {
    const result = firstValueFrom(
      service.create('ws-1', 'project-1', {
        title: 'Write the brief',
        priority: 'HIGH',
        dueDate: '2026-12-24',
        assigneeId: 'user-2',
      }),
    );

    const request = httpMock.expectOne('/api/workspaces/ws-1/projects/project-1/tasks');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      title: 'Write the brief',
      priority: 'HIGH',
      dueDate: '2026-12-24',
      assigneeId: 'user-2',
    });
    request.flush({ data: { task: TASK } }, { status: 201, statusText: 'Created' });

    await expect(result).resolves.toEqual(TASK);
  });

  it('gets one task from encoded ids', async () => {
    const result = firstValueFrom(service.get('ws/1', 'project/1', 'task/1'));

    const request = httpMock.expectOne(
      '/api/workspaces/ws%2F1/projects/project%2F1/tasks/task%2F1',
    );
    expect(request.request.method).toBe('GET');
    request.flush({ data: { task: TASK } });

    await expect(result).resolves.toEqual(TASK);
  });

  it('patches only the fields it is given', async () => {
    const result = firstValueFrom(
      service.update('ws-1', 'project-1', 'task-1', { status: 'DONE' }),
    );

    const request = httpMock.expectOne('/api/workspaces/ws-1/projects/project-1/tasks/task-1');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ status: 'DONE' });
    request.flush({ data: { task: { ...TASK, status: 'DONE' } } });

    await expect(result).resolves.toEqual({ ...TASK, status: 'DONE' });
  });

  it('soft-deletes with DELETE and returns the stamped task', async () => {
    const result = firstValueFrom(service.remove('ws-1', 'project-1', 'task-1'));

    const request = httpMock.expectOne('/api/workspaces/ws-1/projects/project-1/tasks/task-1');
    expect(request.request.method).toBe('DELETE');
    request.flush({ data: { task: { ...TASK, deletedAt: '2026-12-03T09:00:00.000Z' } } });

    await expect(result).resolves.toMatchObject({ deletedAt: '2026-12-03T09:00:00.000Z' });
  });
});

describe('task errors', () => {
  it('maps a missing task to a specific sentence', () => {
    const message = describeTaskError(
      httpError(404, { error: { code: 'TASK_NOT_FOUND' } }),
      'detail',
    );

    expect(message).toBe('Task not found, or it no longer belongs to this project.');
  });

  it('explains an archived project before the generic 409 fallback', () => {
    const message = describeTaskError(
      httpError(409, { error: { code: 'PROJECT_ARCHIVED' } }),
      'create',
    );

    expect(message).toBe('This project is archived. Restore it before changing tasks.');
  });

  it('explains an assignee who is not a member', () => {
    const message = describeTaskError(
      httpError(400, { error: { code: 'ASSIGNEE_NOT_MEMBER' } }),
      'update',
    );

    expect(message).toBe(
      'That person is not a member of this workspace, so they cannot be assigned.',
    );
  });

  it('maps a forbidden delete to a permission sentence', () => {
    const message = describeTaskError(httpError(403, { error: { code: 'FORBIDDEN' } }), 'delete');

    expect(message).toBe('You do not have permission to do that.');
  });

  it('uses the create-specific message for a generic 400', () => {
    const message = describeTaskError(
      httpError(400, { error: { code: 'INVALID_REQUEST' } }),
      'create',
    );

    expect(message).toBe('That task is not valid. Use a title of 2 to 200 characters.');
  });

  it('distinguishes a missing task from a missing project or workspace', () => {
    expect(isTaskNotFound(httpError(404, { error: { code: 'TASK_NOT_FOUND' } }))).toBe(true);
    expect(isTaskNotFound(httpError(404, { error: { code: 'PROJECT_NOT_FOUND' } }))).toBe(false);
    expect(isTaskNotFound(httpError(404, { error: { code: 'WORKSPACE_NOT_FOUND' } }))).toBe(false);
    expect(isTaskNotFound(httpError(500))).toBe(false);
  });
});
