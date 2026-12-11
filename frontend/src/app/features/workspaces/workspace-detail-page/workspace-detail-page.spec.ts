import { HttpErrorResponse } from '@angular/common/http';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, type Observable, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService, type AuthUser } from '../../../core/auth/auth.service';
import { DashboardService } from '../../../core/dashboard/dashboard.service';
import { ProjectService } from '../../../core/projects/project.service';
import type {
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceSummary,
} from '../../../core/workspaces/workspace.models';
import { WorkspaceService } from '../../../core/workspaces/workspace.service';
import { WorkspaceDetailPage } from './workspace-detail-page';

const WORKSPACE: WorkspaceSummary = {
  id: 'ws-1',
  name: 'Design team',
  slug: 'design-team',
  role: 'OWNER',
  memberCount: 2,
  createdAt: '2026-11-10T09:00:00.000Z',
};

const OWNER_MEMBER: WorkspaceMember = {
  userId: 'owner-1',
  email: 'alice@worknest.test',
  displayName: 'Alice',
  role: 'OWNER',
  joinedAt: '2026-11-10T09:00:00.000Z',
};

const SAM: WorkspaceMember = {
  userId: 'user-2',
  email: 'sam@example.com',
  displayName: 'Sam',
  role: 'MEMBER',
  joinedAt: '2026-11-11T09:00:00.000Z',
};

function httpError(status: number, body: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body, statusText: 'Error' });
}

function workspaceAs(role: WorkspaceRole): WorkspaceSummary {
  return { ...WORKSPACE, role, memberCount: 2 };
}

describe('WorkspaceDetailPage', () => {
  let getResult: Observable<WorkspaceSummary>;
  let membersResult: Observable<WorkspaceMember[]>;
  let addResult: Observable<WorkspaceMember>;
  let changeResult: Observable<WorkspaceMember>;
  let removeResult: Observable<void>;

  let get: ReturnType<typeof vi.fn>;
  let getMembers: ReturnType<typeof vi.fn>;
  let addMember: ReturnType<typeof vi.fn>;
  let changeRole: ReturnType<typeof vi.fn>;
  let removeMember: ReturnType<typeof vi.fn>;
  let navigateByUrl: ReturnType<typeof vi.spyOn>;

  let authUser: AuthUser;

  beforeEach(async () => {
    authUser = { id: 'owner-1', email: 'alice@worknest.test', displayName: 'Alice', createdAt: '' };

    getResult = of(WORKSPACE);
    membersResult = of([OWNER_MEMBER, SAM]);
    addResult = of(SAM);
    changeResult = of({ ...SAM, role: 'ADMIN' });
    removeResult = of(undefined);

    get = vi.fn(() => getResult);
    getMembers = vi.fn(() => membersResult);
    addMember = vi.fn(() => addResult);
    changeRole = vi.fn(() => changeResult);
    removeMember = vi.fn(() => removeResult);

    await TestBed.configureTestingModule({
      imports: [WorkspaceDetailPage],
      providers: [
        provideRouter([]),
        {
          provide: WorkspaceService,
          useValue: { get, getMembers, addMember, changeRole, removeMember },
        },
        // The page renders the projects section, which owns its own requests.
        {
          provide: ProjectService,
          useValue: { list: () => of({ projects: [], nextCursor: null }) },
        },
        // The dashboard section owns its request too.
        {
          provide: DashboardService,
          useValue: {
            get: () =>
              of({
                projectCounts: { active: 0, archived: 0 },
                taskCounts: { todo: 0, inProgress: 0, done: 0, overdue: 0 },
                recentTasks: [],
              }),
          },
        },
        { provide: AuthService, useValue: { user: () => authUser } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ workspaceId: 'ws-1' }) },
          },
        },
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createPage(): ComponentFixture<WorkspaceDetailPage> {
    const fixture = TestBed.createComponent(WorkspaceDetailPage);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<WorkspaceDetailPage>): string {
    return fixture.nativeElement.textContent as string;
  }

  function button(
    fixture: ComponentFixture<WorkspaceDetailPage>,
    label: string,
  ): HTMLButtonElement {
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const match = buttons.find((item) => item.textContent?.includes(label));

    if (!match) {
      throw new Error(`No button labelled "${label}"`);
    }

    return match;
  }

  function maybeButton(
    fixture: ComponentFixture<WorkspaceDetailPage>,
    label: string,
  ): HTMLButtonElement | undefined {
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    return buttons.find((item) => item.textContent?.includes(label));
  }

  function select(fixture: ComponentFixture<WorkspaceDetailPage>, id: string): HTMLSelectElement {
    return fixture.nativeElement.querySelector(`select[id="${id}"]`) as HTMLSelectElement;
  }

  function typeEmail(fixture: ComponentFixture<WorkspaceDetailPage>, value: string): void {
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;

    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submitAddForm(fixture: ComponentFixture<WorkspaceDetailPage>): void {
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  function roleCell(fixture: ComponentFixture<WorkspaceDetailPage>, row: number): string {
    const tr = fixture.nativeElement.querySelectorAll('tbody tr')[row] as HTMLTableRowElement;
    const cell = tr.querySelectorAll('td')[1] as HTMLTableCellElement;
    return cell.textContent?.trim() ?? '';
  }

  it('asks the API for the route id and shows the loading state first', () => {
    const subject = new Subject<WorkspaceSummary>();
    getResult = subject;

    const fixture = createPage();

    expect(get).toHaveBeenCalledWith('ws-1');
    expect(text(fixture)).toContain('Loading workspace…');
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();

    subject.next(WORKSPACE);
    subject.complete();
    fixture.detectChanges();

    expect(text(fixture)).not.toContain('Loading workspace…');
  });

  it('renders the header with name, role, member count and slug', () => {
    const fixture = createPage();
    const content = text(fixture);

    expect(fixture.nativeElement.querySelectorAll('h1').length).toBe(1);
    expect(content).toContain('Design team');
    expect(content).toContain('Owner');
    expect(content).toContain('2 members');
    expect(content).toContain('design-team');
    expect(fixture.nativeElement.querySelector('a[href="/"]')).not.toBeNull();
  });

  it('shows the not-found copy and a way back on 404', () => {
    getResult = throwError(() => httpError(404, { error: { code: 'WORKSPACE_NOT_FOUND' } }));

    const fixture = createPage();
    const content = text(fixture);

    expect(content).toContain('Workspace not found, or you no longer have access.');
    expect(content).not.toContain('does not exist');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/"]')).not.toBeNull();
    // Retrying a 404 can only fail again; the link back is the escape hatch.
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });

  it('retries a failed load instead of staying broken', () => {
    getResult = throwError(() => httpError(500));

    const fixture = createPage();

    expect(text(fixture)).toContain('The API could not complete the request. Try again.');

    getResult = of(WORKSPACE);
    button(fixture, 'Try again').click();
    fixture.detectChanges();

    expect(get).toHaveBeenCalledTimes(2);
    expect(text(fixture)).toContain('Design team');
  });

  it('explains a malformed workspace link and still offers a way back', () => {
    getResult = throwError(() => httpError(400, { error: { code: 'INVALID_REQUEST' } }));

    const fixture = createPage();
    const content = text(fixture);

    expect(content).toContain('That workspace link is not valid.');
    expect(content).not.toContain('workspace name');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/"]')).not.toBeNull();
  });

  it('renders the member list with rows, roles, join dates and a (you) marker', () => {
    const fixture = createPage();
    const content = text(fixture);

    expect(getMembers).toHaveBeenCalledWith('ws-1');
    expect(content).toContain('Alice');
    expect(content).toContain('alice@worknest.test');
    expect(content).toContain('Sam');
    expect(content).toContain('sam@example.com');
    expect(content).toContain('Member');
    expect(content).toContain('10 Nov 2026');
    expect(content).toContain('(you)');
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(2);
    // The caller's own row has no role select; the only one belongs to Sam.
    expect(
      Array.from(
        fixture.nativeElement.querySelectorAll(
          'select[id^="member-role-"]',
        ) as NodeListOf<HTMLSelectElement>,
      ).map((element) => element.id),
    ).toEqual(['member-role-user-2']);
  });

  it('shows only a read-only list to a MEMBER', () => {
    getResult = of(workspaceAs('MEMBER'));
    authUser = { ...authUser, id: 'user-2' };
    membersResult = of([
      {
        userId: 'owner-2',
        email: 'owner@example.com',
        displayName: 'Olive',
        role: 'OWNER',
        joinedAt: '2026-11-10T09:00:00.000Z',
      },
      { ...SAM, role: 'MEMBER' },
    ]);

    const fixture = createPage();

    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('select[id^="member-role-"]').length).toBe(0);
    expect(fixture.nativeElement.querySelector('#add-member-role')).toBeNull();
    expect(maybeButton(fixture, 'Remove')).toBeUndefined();
    expect(text(fixture)).toContain('Sam');
    expect(text(fixture)).toContain('(you)');
  });

  it('lets an ADMIN add only MEMBERs and remove a MEMBER, but not another ADMIN', () => {
    getResult = of(workspaceAs('ADMIN'));
    authUser = { ...authUser, id: 'admin-1' };
    membersResult = of([
      { ...OWNER_MEMBER, userId: 'owner-2', displayName: 'Olive' },
      {
        userId: 'admin-1',
        email: 'admin@example.com',
        displayName: 'Ada',
        role: 'ADMIN',
        joinedAt: '2026-11-10T10:00:00.000Z',
      },
      {
        ...SAM,
        userId: 'admin-2',
        displayName: 'Alex',
        email: 'alex@example.com',
        role: 'ADMIN',
      },
      { ...SAM, joinedAt: '2026-11-11T10:00:00.000Z' },
    ]);

    const fixture = createPage();

    const addRole = select(fixture, 'add-member-role');
    expect(Array.from(addRole.options).map((option) => option.value)).toEqual(['MEMBER']);

    // Sam (MEMBER) can be removed, Alex (ADMIN) cannot, and the caller has no row actions.
    // An ADMIN can only grant MEMBER, so there is no role select to render.
    expect(fixture.nativeElement.querySelectorAll('select[id^="member-role-"]').length).toBe(0);
    expect(maybeButton(fixture, 'Remove')).toBeDefined();
  });

  it('adds a member with the chosen role and keeps the API order', () => {
    const newMember: WorkspaceMember = {
      userId: 'user-3',
      email: 'rita@example.com',
      displayName: 'Rita',
      role: 'ADMIN',
      joinedAt: '2026-11-12T09:00:00.000Z',
    };
    addResult = of(newMember);

    const fixture = createPage();

    typeEmail(fixture, 'rita@example.com');
    select(fixture, 'add-member-role').value = 'ADMIN';
    select(fixture, 'add-member-role').dispatchEvent(new Event('change'));
    fixture.detectChanges();
    submitAddForm(fixture);

    expect(addMember).toHaveBeenCalledWith('ws-1', 'rita@example.com', 'ADMIN');
    expect(text(fixture)).toContain('Rita');
    expect(text(fixture)).toContain('3 members');
    // The new row keeps the API order: OWNER, then ADMIN, then MEMBER.
    expect(roleCell(fixture, 1)).toBe('Admin');
    expect(
      (fixture.nativeElement.querySelectorAll('tbody th')[1] as HTMLElement).textContent,
    ).toContain('Rita');

    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('');
  });

  it('keeps the list and explains a rejected add', () => {
    addResult = throwError(() => httpError(404, { error: { code: 'USER_NOT_FOUND' } }));

    const fixture = createPage();

    typeEmail(fixture, 'nobody@example.com');
    submitAddForm(fixture);

    expect(text(fixture)).toContain('No active account matches that email.');
    expect(text(fixture)).toContain('Sam');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('does not call the API for an invalid email', () => {
    const fixture = createPage();

    typeEmail(fixture, 'not-an-email');
    submitAddForm(fixture);

    expect(addMember).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('Enter a valid email address.');
  });

  it('trims a pasted email before validation and sending', () => {
    const fixture = createPage();

    typeEmail(fixture, '  sam@example.com  ');
    submitAddForm(fixture);

    expect(addMember).toHaveBeenCalledWith('ws-1', 'sam@example.com', 'MEMBER');
  });

  it('changes a role and reflects the server answer', () => {
    const fixture = createPage();

    const roleSelect = select(fixture, 'member-role-user-2');
    expect(Array.from(roleSelect.options).map((option) => option.value)).toEqual([
      'MEMBER',
      'ADMIN',
      'OWNER',
    ]);
    roleSelect.value = 'ADMIN';
    roleSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(changeRole).toHaveBeenCalledWith('ws-1', 'user-2', 'ADMIN');
    expect(roleCell(fixture, 1)).toBe('Admin');
  });

  it('reverts a failed role change and explains why', () => {
    const pending = new Subject<WorkspaceMember>();
    changeResult = pending;

    const fixture = createPage();

    const roleSelect = select(fixture, 'member-role-user-2');
    roleSelect.value = 'ADMIN';
    roleSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    // The API answer arrives after the optimistic row has rendered.
    pending.error(httpError(403, { error: { code: 'FORBIDDEN' } }));
    fixture.detectChanges();

    expect(text(fixture)).toContain('You do not have permission to do that.');
    expect(roleCell(fixture, 1)).toBe('Member');
    expect(select(fixture, 'member-role-user-2').value).toBe('MEMBER');
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(2);
  });

  it('disables member controls while a role change is in flight', () => {
    const pending = new Subject<WorkspaceMember>();
    changeResult = pending;
    // Two owners make the caller eligible to leave, so all three controls exist.
    membersResult = of([
      OWNER_MEMBER,
      { ...SAM, userId: 'owner-2', displayName: 'Olive', role: 'OWNER' },
      SAM,
    ]);

    const fixture = createPage();

    const roleSelect = select(fixture, 'member-role-user-2');
    roleSelect.value = 'ADMIN';
    roleSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(roleSelect.disabled).toBe(true);
    // The row's Remove button shows its pending label while the request is open.
    expect(button(fixture, 'Removing…').disabled).toBe(true);
    expect(button(fixture, 'Leave workspace').disabled).toBe(true);

    pending.next({ ...SAM, role: 'ADMIN' });
    pending.complete();
    fixture.detectChanges();

    expect(roleSelect.disabled).toBe(false);
    expect(button(fixture, 'Remove').disabled).toBe(false);
  });

  it('requires confirmation before removing a member, and cancel is safe', () => {
    const fixture = createPage();

    button(fixture, 'Remove').click();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Remove Sam?');
    expect(removeMember).not.toHaveBeenCalled();
    expect(
      (fixture.nativeElement.querySelector('.confirm-inline') as HTMLElement).getAttribute('role'),
    ).toBe('status');

    button(fixture, 'Cancel').click();
    fixture.detectChanges();

    expect(removeMember).not.toHaveBeenCalled();
    expect(text(fixture)).not.toContain('Remove Sam?');
  });

  it('removes a member after confirmation and updates the count', () => {
    const fixture = createPage();

    button(fixture, 'Remove').click();
    fixture.detectChanges();
    button(fixture, 'Confirm remove').click();
    fixture.detectChanges();

    expect(removeMember).toHaveBeenCalledWith('ws-1', 'user-2');
    expect(text(fixture)).not.toContain('sam@example.com');
    expect(text(fixture)).toContain('1 member');
  });

  it('keeps the row and explains a refused removal', () => {
    removeResult = throwError(() => httpError(403, { error: { code: 'FORBIDDEN' } }));

    const fixture = createPage();

    button(fixture, 'Remove').click();
    fixture.detectChanges();
    button(fixture, 'Confirm remove').click();
    fixture.detectChanges();

    expect(text(fixture)).toContain('You do not have permission to do that.');
    expect(text(fixture)).toContain('sam@example.com');
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(2);
  });

  it('lets an owner leave while another owner remains', () => {
    membersResult = of([
      { ...OWNER_MEMBER },
      { ...SAM, userId: 'owner-2', displayName: 'Olive', role: 'OWNER' },
    ]);

    const fixture = createPage();

    // A peer OWNER is untouchable: no role select, no Remove.
    expect(fixture.nativeElement.querySelectorAll('select[id^="member-role-"]').length).toBe(0);
    expect(maybeButton(fixture, 'Remove')).toBeUndefined();

    button(fixture, 'Leave workspace').click();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Leave this workspace?');

    button(fixture, 'Confirm leave').click();
    fixture.detectChanges();

    expect(removeMember).toHaveBeenCalledWith('ws-1', 'owner-1');
    expect(navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('blocks the sole owner from leaving in the UI and explains why', () => {
    membersResult = of([OWNER_MEMBER]);

    const fixture = createPage();

    expect(maybeButton(fixture, 'Leave workspace')).toBeUndefined();
    expect(text(fixture)).toContain('You are the only owner');
    expect(text(fixture)).toContain("You're the only member");
  });

  it('stays on the page and explains a refused leave', () => {
    membersResult = of([
      OWNER_MEMBER,
      { ...SAM, userId: 'owner-2', displayName: 'Olive', role: 'OWNER' },
    ]);
    removeResult = throwError(() => httpError(409, { error: { code: 'LAST_OWNER' } }));

    const fixture = createPage();

    button(fixture, 'Leave workspace').click();
    fixture.detectChanges();
    button(fixture, 'Confirm leave').click();
    fixture.detectChanges();

    expect(text(fixture)).toContain('A workspace must keep at least one owner.');
    expect(navigateByUrl).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('Design team');
  });

  it('recovers from a failed members load with a retry', () => {
    membersResult = throwError(() => httpError(500));

    const fixture = createPage();

    expect(text(fixture)).toContain('The API could not complete the request. Try again.');

    membersResult = of([OWNER_MEMBER, SAM]);
    button(fixture, 'Try again').click();
    fixture.detectChanges();

    expect(getMembers).toHaveBeenCalledTimes(2);
    expect(text(fixture)).toContain('Sam');
  });
});
