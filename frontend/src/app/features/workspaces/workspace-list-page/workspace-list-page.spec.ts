import { HttpErrorResponse } from '@angular/common/http';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, type Observable, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService, type AuthUser } from '../../../core/auth/auth.service';
import type { WorkspaceSummary } from '../../../core/workspaces/workspace.models';
import { WorkspaceService } from '../../../core/workspaces/workspace.service';
import { WorkspaceListPage } from './workspace-list-page';

const USER: AuthUser = {
  id: 'user-1',
  email: 'alice@worknest.test',
  displayName: 'Alice',
  createdAt: '2026-11-02T10:00:00.000Z',
};

const WORKSPACE: WorkspaceSummary = {
  id: 'ws-1',
  name: 'Design team',
  slug: 'design-team',
  role: 'OWNER',
  memberCount: 3,
  createdAt: '2026-11-10T09:00:00.000Z',
};

const SECOND_WORKSPACE: WorkspaceSummary = {
  id: 'ws-2',
  name: 'Ops',
  slug: 'ops',
  role: 'MEMBER',
  memberCount: 1,
  createdAt: '2026-11-10T10:00:00.000Z',
};

function httpError(status: number, body: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body, statusText: 'Error' });
}

describe('WorkspaceListPage', () => {
  let listResult: Observable<WorkspaceSummary[]>;
  let createResult: Observable<WorkspaceSummary>;
  let logoutResult: Observable<void>;
  let list: ReturnType<typeof vi.fn>;
  let create: ReturnType<typeof vi.fn>;
  let logout: ReturnType<typeof vi.fn>;
  let navigateByUrl: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    listResult = of([]);
    createResult = of(WORKSPACE);
    logoutResult = of(undefined);
    list = vi.fn(() => listResult);
    create = vi.fn(() => createResult);
    logout = vi.fn(() => logoutResult);

    await TestBed.configureTestingModule({
      imports: [WorkspaceListPage],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { user: () => USER, logout },
        },
        { provide: WorkspaceService, useValue: { list, create } },
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createPage(): ComponentFixture<WorkspaceListPage> {
    const fixture = TestBed.createComponent(WorkspaceListPage);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<WorkspaceListPage>): string {
    return fixture.nativeElement.textContent as string;
  }

  function button(fixture: ComponentFixture<WorkspaceListPage>, label: string): HTMLButtonElement {
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const match = buttons.find((item) => item.textContent?.includes(label));

    if (!match) {
      throw new Error(`No button labelled "${label}"`);
    }

    return match;
  }

  function typeName(fixture: ComponentFixture<WorkspaceListPage>, value: string): void {
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit(fixture: ComponentFixture<WorkspaceListPage>): void {
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  it('renders one heading, the signed-in name and a labelled create form', () => {
    const fixture = createPage();
    const content = text(fixture);

    expect(fixture.nativeElement.querySelectorAll('h1').length).toBe(1);
    expect(content).toContain('Your workspaces');
    expect(content).toContain('Alice');
    expect(content).toContain('Workspace name');
    expect(content).toContain('2 to 80 characters');
  });

  it('shows the loading state until the list resolves', () => {
    const subject = new Subject<WorkspaceSummary[]>();
    listResult = subject;

    const fixture = createPage();

    expect(text(fixture)).toContain('Loading workspaces…');
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();

    subject.next([]);
    subject.complete();
    fixture.detectChanges();

    expect(text(fixture)).not.toContain('Loading workspaces…');
    expect(text(fixture)).toContain('No workspaces yet. Create your first one.');
  });

  it('shows the empty copy when the caller has no workspaces', () => {
    listResult = of([]);

    const fixture = createPage();
    const empty = fixture.nativeElement.querySelector('.state') as HTMLElement;

    expect(text(fixture)).toContain('No workspaces yet. Create your first one.');
    expect(empty.getAttribute('role')).toBe('status');
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('lists each workspace with its role, member count and link', () => {
    listResult = of([WORKSPACE, SECOND_WORKSPACE]);

    const fixture = createPage();
    const content = text(fixture);
    const link = fixture.nativeElement.querySelector(
      'a[href="/workspaces/ws-1"]',
    ) as HTMLAnchorElement;

    expect(content).toContain('Design team');
    expect(content).toContain('Owner');
    expect(content).toContain('3 members');
    expect(content).toContain('Ops');
    expect(content).toContain('Member');
    expect(content).toContain('1 member');
    expect(content).not.toContain('1 members');
    expect(link.textContent).toContain('Design team');
  });

  it('shows the mapped error and retries the list request', () => {
    listResult = throwError(() => httpError(500));

    const fixture = createPage();

    expect(text(fixture)).toContain('The API could not complete the request. Try again.');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();

    listResult = of([WORKSPACE]);
    button(fixture, 'Try again').click();
    fixture.detectChanges();

    expect(list).toHaveBeenCalledTimes(2);
    expect(text(fixture)).toContain('Design team');
  });

  it('creates a trimmed workspace, clears the form and enters it', () => {
    const createSubject = new Subject<WorkspaceSummary>();
    createResult = createSubject;

    const fixture = createPage();
    typeName(fixture, '  Design team  ');
    submit(fixture);

    expect(create).toHaveBeenCalledWith('Design team');

    const submitButton = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    expect(submitButton.disabled).toBe(true);
    expect(submitButton.textContent).toContain('Creating');

    createSubject.next(WORKSPACE);
    createSubject.complete();
    fixture.detectChanges();

    expect(navigateByUrl).toHaveBeenCalledWith('/workspaces/ws-1');

    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('');
    expect(submitButton.disabled).toBe(false);
  });

  it('rejects a name that is too short without calling the API', () => {
    const fixture = createPage();
    typeName(fixture, ' a ');
    submit(fixture);

    expect(text(fixture)).toContain('Enter a workspace name (2 to 80 characters).');
    expect(create).not.toHaveBeenCalled();
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('rejects a whitespace-only name without calling the API', () => {
    const fixture = createPage();
    typeName(fixture, '    ');
    submit(fixture);

    expect(text(fixture)).toContain('Enter a workspace name (2 to 80 characters).');
    expect(create).not.toHaveBeenCalled();
  });

  it('explains a rejected create without navigating away', () => {
    createResult = throwError(() => httpError(400, { error: { code: 'INVALID_REQUEST' } }));

    const fixture = createPage();
    typeName(fixture, 'Design team');
    submit(fixture);
    fixture.detectChanges();

    expect(text(fixture)).toContain('That workspace name is not valid. Use 2 to 80 characters.');
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('clears a previous create error when a later attempt succeeds', () => {
    createResult = throwError(() => new Error('network'));

    const fixture = createPage();
    typeName(fixture, 'First try');
    submit(fixture);
    fixture.detectChanges();

    expect(text(fixture)).toContain('The API could not complete the request. Try again.');

    createResult = of(WORKSPACE);
    typeName(fixture, 'Design team');
    submit(fixture);
    fixture.detectChanges();

    expect(text(fixture)).not.toContain('The API could not complete the request. Try again.');
    expect(navigateByUrl).toHaveBeenCalledWith('/workspaces/ws-1');
  });

  it('signs out through the auth service and returns to login', async () => {
    const fixture = createPage();

    button(fixture, 'Sign out').click();
    await fixture.whenStable();

    expect(logout).toHaveBeenCalledTimes(1);
    expect(navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('keeps the user on the page and explains a failed sign-out', () => {
    logoutResult = throwError(() => new Error('network'));

    const fixture = createPage();
    button(fixture, 'Sign out').click();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Could not sign out. Check the API and try again.');
    expect(navigateByUrl).not.toHaveBeenCalled();
  });
});
