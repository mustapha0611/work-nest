import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { describeProjectError, isProjectNotFound } from './project-errors';
import type { ProjectSummary } from './project.models';
import { ProjectService } from './project.service';

const PROJECT: ProjectSummary = {
  id: 'project-1',
  name: 'Website redesign',
  description: 'Q1 launch',
  status: 'ACTIVE',
  archivedAt: null,
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedAt: '2026-12-01T09:00:00.000Z',
};

function httpError(status: number, body: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body, statusText: 'Error' });
}

describe('ProjectService', () => {
  let service: ProjectService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(ProjectService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('lists projects with the default active filter', async () => {
    const result = firstValueFrom(service.list('ws-1'));

    const request = httpMock.expectOne(
      (candidate) =>
        candidate.url === '/api/workspaces/ws-1/projects' &&
        candidate.params.get('status') === 'active',
    );

    expect(request.request.method).toBe('GET');
    request.flush({ data: { projects: [PROJECT], nextCursor: null } });

    await expect(result).resolves.toEqual({ projects: [PROJECT], nextCursor: null });
  });

  it('sends the chosen filter and unwraps the envelope', async () => {
    const result = firstValueFrom(service.list('ws-1', { status: 'archived' }));

    const request = httpMock.expectOne(
      (candidate) =>
        candidate.url === '/api/workspaces/ws-1/projects' &&
        candidate.params.get('status') === 'archived' &&
        !candidate.params.has('q'),
    );

    request.flush({ data: { projects: [], nextCursor: null } });

    await expect(result).resolves.toEqual({ projects: [], nextCursor: null });
  });

  it('sends a search, cursor and page size when given', async () => {
    const result = firstValueFrom(
      service.list('ws-1', { status: 'all', q: 'web', cursor: 'project-9', limit: 5 }),
    );

    const request = httpMock.expectOne(
      (candidate) =>
        candidate.url === '/api/workspaces/ws-1/projects' &&
        candidate.params.get('status') === 'all' &&
        candidate.params.get('q') === 'web' &&
        candidate.params.get('cursor') === 'project-9' &&
        candidate.params.get('limit') === '5',
    );

    request.flush({ data: { projects: [PROJECT], nextCursor: 'project-1' } });

    await expect(result).resolves.toEqual({ projects: [PROJECT], nextCursor: 'project-1' });
  });

  it('creates a project with the name and description', async () => {
    const result = firstValueFrom(service.create('ws-1', 'Website redesign', 'Q1 launch'));

    const request = httpMock.expectOne('/api/workspaces/ws-1/projects');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ name: 'Website redesign', description: 'Q1 launch' });
    request.flush({ data: { project: PROJECT } }, { status: 201, statusText: 'Created' });

    await expect(result).resolves.toEqual(PROJECT);
  });

  it('gets one project from encoded ids', async () => {
    const result = firstValueFrom(service.get('ws/1', 'project/1'));

    const request = httpMock.expectOne('/api/workspaces/ws%2F1/projects/project%2F1');
    expect(request.request.method).toBe('GET');
    request.flush({ data: { project: PROJECT } });

    await expect(result).resolves.toEqual(PROJECT);
  });

  it('patches only the fields it is given', async () => {
    const result = firstValueFrom(service.update('ws-1', 'project-1', { name: 'Renamed' }));

    const request = httpMock.expectOne('/api/workspaces/ws-1/projects/project-1');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ name: 'Renamed' });
    request.flush({ data: { project: { ...PROJECT, name: 'Renamed' } } });

    await expect(result).resolves.toEqual({ ...PROJECT, name: 'Renamed' });
  });

  it('posts to the archive and restore actions', async () => {
    const archived = firstValueFrom(service.archive('ws-1', 'project-1'));

    const archiveRequest = httpMock.expectOne('/api/workspaces/ws-1/projects/project-1/archive');
    expect(archiveRequest.request.method).toBe('POST');
    archiveRequest.flush({
      data: { project: { ...PROJECT, status: 'ARCHIVED', archivedAt: '2026-12-02T09:00:00.000Z' } },
    });

    await expect(archived).resolves.toMatchObject({ status: 'ARCHIVED' });

    const restored = firstValueFrom(service.restore('ws-1', 'project-1'));

    const restoreRequest = httpMock.expectOne('/api/workspaces/ws-1/projects/project-1/restore');
    expect(restoreRequest.request.method).toBe('POST');
    restoreRequest.flush({ data: { project: PROJECT } });

    await expect(restored).resolves.toEqual(PROJECT);
  });
});

describe('project errors', () => {
  it('maps a missing project to a specific sentence', () => {
    const message = describeProjectError(
      httpError(404, { error: { code: 'PROJECT_NOT_FOUND' } }),
      'detail',
    );

    expect(message).toBe('Project not found, or it no longer belongs to this workspace.');
  });

  it('maps a forbidden mutation to a permission sentence', () => {
    const message = describeProjectError(
      httpError(403, { error: { code: 'FORBIDDEN' } }),
      'update',
    );

    expect(message).toBe('You do not have permission to do that.');
  });

  it('uses the create-specific message for a 400', () => {
    const message = describeProjectError(
      httpError(400, { error: { code: 'INVALID_REQUEST' } }),
      'create',
    );

    expect(message).toBe('That project name is not valid. Use 2 to 80 characters.');
  });

  it('maps a workspace 404 to the workspace sentence, not the project one', () => {
    const message = describeProjectError(
      httpError(404, { error: { code: 'WORKSPACE_NOT_FOUND' } }),
      'list',
    );

    expect(message).toBe('Workspace not found, or you no longer have access.');
  });

  it('distinguishes a missing project from a missing workspace', () => {
    expect(isProjectNotFound(httpError(404, { error: { code: 'PROJECT_NOT_FOUND' } }))).toBe(true);
    expect(isProjectNotFound(httpError(404, { error: { code: 'WORKSPACE_NOT_FOUND' } }))).toBe(
      false,
    );
    expect(isProjectNotFound(httpError(500))).toBe(false);
  });
});
