import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { describeWorkspaceError, isWorkspaceNotFound } from './workspace-errors';
import type { WorkspaceMember, WorkspaceSummary } from './workspace.models';
import { WorkspaceService } from './workspace.service';

const WORKSPACE: WorkspaceSummary = {
  id: 'ws-1',
  name: 'Design team',
  slug: 'design-team',
  role: 'OWNER',
  memberCount: 3,
  createdAt: '2026-11-10T09:00:00.000Z',
};

const MEMBER: WorkspaceMember = {
  userId: 'user-2',
  email: 'sam@example.com',
  displayName: 'Sam',
  role: 'MEMBER',
  joinedAt: '2026-11-11T09:00:00.000Z',
};

function httpError(status: number, body: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body, statusText: 'Error' });
}

describe('WorkspaceService', () => {
  let service: WorkspaceService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(WorkspaceService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('lists workspaces and unwraps the response envelope', async () => {
    const result = firstValueFrom(service.list());

    const request = httpMock.expectOne('/api/workspaces');
    expect(request.request.method).toBe('GET');
    request.flush({ data: { workspaces: [WORKSPACE] } });

    await expect(result).resolves.toEqual([WORKSPACE]);
  });

  it('creates a workspace with the name payload and returns the created workspace', async () => {
    const result = firstValueFrom(service.create('Design team'));

    const request = httpMock.expectOne('/api/workspaces');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ name: 'Design team' });
    request.flush({ data: { workspace: WORKSPACE } }, { status: 201, statusText: 'Created' });

    await expect(result).resolves.toEqual(WORKSPACE);
  });

  it('gets one workspace from an encoded id', async () => {
    const id = 'ws/one two';
    const result = firstValueFrom(service.get(id));

    const request = httpMock.expectOne('/api/workspaces/ws%2Fone%20two');
    expect(request.request.method).toBe('GET');
    request.flush({ data: { workspace: { ...WORKSPACE, id } } });

    await expect(result).resolves.toEqual({ ...WORKSPACE, id });
  });

  it('surfaces API failures instead of inventing a workspace', async () => {
    const result = firstValueFrom(service.get('ws-1'));

    httpMock
      .expectOne('/api/workspaces/ws-1')
      .flush(
        { error: { code: 'WORKSPACE_NOT_FOUND', message: 'Workspace not found.' } },
        { status: 404, statusText: 'Not Found' },
      );

    await expect(result).rejects.toBeInstanceOf(HttpErrorResponse);
  });

  it('lists members and unwraps the response envelope', async () => {
    const result = firstValueFrom(service.getMembers('ws-1'));

    const request = httpMock.expectOne('/api/workspaces/ws-1/members');
    expect(request.request.method).toBe('GET');
    request.flush({ data: { members: [MEMBER] } });

    await expect(result).resolves.toEqual([MEMBER]);
  });

  it('adds a member with an email and role payload', async () => {
    const result = firstValueFrom(service.addMember('ws-1', 'sam@example.com', 'MEMBER'));

    const request = httpMock.expectOne('/api/workspaces/ws-1/members');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'sam@example.com', role: 'MEMBER' });
    request.flush({ data: { member: MEMBER } }, { status: 201, statusText: 'Created' });

    await expect(result).resolves.toEqual(MEMBER);
  });

  it('changes a role through the encoded member URL', async () => {
    const result = firstValueFrom(service.changeRole('ws/1', 'user/2', 'ADMIN'));

    const request = httpMock.expectOne('/api/workspaces/ws%2F1/members/user%2F2');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ role: 'ADMIN' });
    request.flush({ data: { member: { ...MEMBER, role: 'ADMIN' } } });

    await expect(result).resolves.toEqual({ ...MEMBER, role: 'ADMIN' });
  });

  it('removes a member and resolves on the empty 204', async () => {
    const result = firstValueFrom(service.removeMember('ws-1', 'user-2'));

    const request = httpMock.expectOne('/api/workspaces/ws-1/members/user-2');
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });

    await expect(result).resolves.toBeNull();
  });
});

describe('describeWorkspaceError', () => {
  it('explains an unreachable API', () => {
    expect(describeWorkspaceError(httpError(0))).toBe(
      'Cannot reach the API. Make sure the backend is running and try again.',
    );
  });

  it('asks the user to sign in again on 401', () => {
    expect(describeWorkspaceError(httpError(401, { error: { code: 'UNAUTHENTICATED' } }))).toBe(
      'Your session has expired. Sign in again.',
    );
  });

  it('explains a role that is too low', () => {
    expect(describeWorkspaceError(httpError(403, { error: { code: 'FORBIDDEN' } }))).toBe(
      'You do not have permission to do that.',
    );
  });

  it('stays vague about a missing workspace so ids cannot be probed', () => {
    const message = describeWorkspaceError(
      httpError(404, { error: { code: 'WORKSPACE_NOT_FOUND' } }),
    );

    expect(message).toBe('Workspace not found, or you no longer have access.');
    expect(message).not.toContain('does not exist');
  });

  it('maps a 400 to the copy that belongs to the screen', () => {
    const error = httpError(400, { error: { code: 'INVALID_REQUEST' } });

    expect(describeWorkspaceError(error, 'create')).toBe(
      'That workspace name is not valid. Use 2 to 80 characters.',
    );
    expect(describeWorkspaceError(error, 'detail')).toBe('That workspace link is not valid.');
    expect(describeWorkspaceError(error)).toBe(
      'The request was not valid. Reload the page and try again.',
    );
  });

  it('asks the user to reload on 409', () => {
    expect(describeWorkspaceError(httpError(409))).toBe(
      'The workspace could not be changed. Reload and try again.',
    );
  });

  it('explains the four membership refusals by code, not by status', () => {
    expect(
      describeWorkspaceError(httpError(404, { error: { code: 'USER_NOT_FOUND' } }), 'member'),
    ).toBe('No active account matches that email.');
    expect(
      describeWorkspaceError(httpError(404, { error: { code: 'MEMBER_NOT_FOUND' } }), 'member'),
    ).toBe('That person is no longer a member of this workspace.');
    expect(
      describeWorkspaceError(httpError(409, { error: { code: 'ALREADY_MEMBER' } }), 'member'),
    ).toBe('That account is already a member of this workspace.');
    expect(
      describeWorkspaceError(httpError(409, { error: { code: 'LAST_OWNER' } }), 'member'),
    ).toBe('A workspace must keep at least one owner. Promote someone else first.');
  });

  it('uses member copy for an invalid member request', () => {
    expect(
      describeWorkspaceError(httpError(400, { error: { code: 'INVALID_REQUEST' } }), 'member'),
    ).toBe('That member change is not valid. Check the email or role and try again.');
  });

  it('falls back to a safe message without leaking the response body', () => {
    const message = describeWorkspaceError(httpError(500, { error: { code: 'BOOM' } }));

    expect(message).toBe('The API could not complete the request. Try again.');
    expect(message).not.toContain('BOOM');
  });

  it('handles a non-HTTP error', () => {
    expect(describeWorkspaceError(new Error('boom'))).toBe(
      'The API could not complete the request. Try again.',
    );
  });
});

describe('isWorkspaceNotFound', () => {
  it('is true for a 404 even without a body', () => {
    expect(isWorkspaceNotFound(httpError(404))).toBe(true);
  });

  it('is true for the WORKSPACE_NOT_FOUND code', () => {
    expect(isWorkspaceNotFound(httpError(404, { error: { code: 'WORKSPACE_NOT_FOUND' } }))).toBe(
      true,
    );
  });

  it('is false for a member whose role is too low', () => {
    expect(isWorkspaceNotFound(httpError(403, { error: { code: 'FORBIDDEN' } }))).toBe(false);
  });

  it('is false for a non-HTTP error', () => {
    expect(isWorkspaceNotFound(new Error('boom'))).toBe(false);
  });

  it('is false for 404s about a person, not the workspace', () => {
    expect(isWorkspaceNotFound(httpError(404, { error: { code: 'USER_NOT_FOUND' } }))).toBe(false);
    expect(isWorkspaceNotFound(httpError(404, { error: { code: 'MEMBER_NOT_FOUND' } }))).toBe(
      false,
    );
  });
});
