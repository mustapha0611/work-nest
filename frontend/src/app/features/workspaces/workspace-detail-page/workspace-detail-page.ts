import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import {
  type AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import {
  describeWorkspaceError,
  isWorkspaceNotFound,
} from '../../../core/workspaces/workspace-errors';
import { WorkspaceService } from '../../../core/workspaces/workspace.service';
import {
  isWorkspaceRole,
  type WorkspaceMember,
  type WorkspaceRole,
  type WorkspaceSummary,
} from '../../../core/workspaces/workspace.models';
import { Badge, type BadgeTone } from '../../../shared/ui/badge/badge';
import { Button } from '../../../shared/ui/button/button';
import { SelectField, type SelectOption } from '../../../shared/ui/select-field/select-field';
import { TextField } from '../../../shared/ui/text-field/text-field';
import { DashboardSection } from '../../dashboard/dashboard-section/dashboard-section';
import { ProjectListSection } from '../../projects/project-list-section/project-list-section';

const NOT_FOUND_MESSAGE = 'Workspace not found, or you no longer have access.';

/** Trimmed before measuring, mirroring the API's `z.string().trim().email()`. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isEmailValid(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

/**
 * The UI mirrors the server's rank order only to decide what to *show*.
 *
 * Every action is re-checked by the API; hiding a control is convenience, not
 * security. Keeping the ranks in one map here avoids scattering comparisons.
 */
const ROLE_RANK: Record<WorkspaceRole, number> = { MEMBER: 1, ADMIN: 2, OWNER: 3 };

const ROLE_LABELS: Record<WorkspaceRole, string> = {
  MEMBER: 'Member',
  ADMIN: 'Admin',
  OWNER: 'Owner',
};

const ROLE_TONES: Record<WorkspaceRole, BadgeTone> = {
  MEMBER: 'neutral',
  ADMIN: 'success',
  OWNER: 'info',
};

const ROLE_ORDER: readonly WorkspaceRole[] = ['MEMBER', 'ADMIN', 'OWNER'];

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function toRoleOption(role: WorkspaceRole): SelectOption {
  return { value: role, label: ROLE_LABELS[role] };
}

/**
 * One workspace: its header and the members panel.
 *
 * The id comes from the route, but access is not decided here: the API answers
 * 404 for a workspace the caller cannot read, and this page only renders that
 * answer.
 */
@Component({
  selector: 'wn-workspace-detail-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    Badge,
    Button,
    SelectField,
    TextField,
    DashboardSection,
    ProjectListSection,
  ],
  templateUrl: './workspace-detail-page.html',
  styleUrl: './workspace-detail-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkspaceDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly workspaceService = inject(WorkspaceService);
  private readonly auth = inject(AuthService);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  // No `withComponentInputBinding` in this app, so the snapshot is the source.
  protected readonly workspaceId = this.route.snapshot.paramMap.get('workspaceId');

  protected readonly workspace = signal<WorkspaceSummary | null>(null);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly notFound = signal(false);

  protected readonly members = signal<WorkspaceMember[]>([]);
  protected readonly membersLoading = signal(true);
  protected readonly membersError = signal<string | null>(null);

  protected readonly form = this.formBuilder.group({
    email: ['', [Validators.required]],
  });
  protected readonly addRole = signal<WorkspaceRole>('MEMBER');
  protected readonly adding = signal(false);
  protected readonly addSubmitted = signal(false);
  protected readonly addError = signal<string | null>(null);

  /** One member mutation at a time keeps the table coherent and the tests simple. */
  protected readonly pendingUserId = signal<string | null>(null);
  protected readonly memberError = signal<string | null>(null);
  protected readonly confirmingUserId = signal<string | null>(null);
  protected readonly confirmingLeave = signal(false);
  protected readonly leaving = signal(false);

  protected readonly currentUserId = computed(() => this.auth.user()?.id ?? null);
  protected readonly callerRole = computed<WorkspaceRole | null>(
    () => this.workspace()?.role ?? null,
  );

  protected readonly canAddMembers = computed(() => {
    const role = this.callerRole();
    return role !== null && ROLE_RANK[role] >= ROLE_RANK.ADMIN;
  });

  protected readonly grantableRoles = computed<readonly WorkspaceRole[]>(() => {
    const caller = this.callerRole();
    return caller === null ? [] : ROLE_ORDER.filter((role) => this.canGrant(caller, role));
  });

  protected readonly addRoleOptions = computed(() =>
    this.grantableRoles().map((role) => toRoleOption(role)),
  );

  protected readonly ownerCount = computed(
    () => this.members().filter((member) => member.role === 'OWNER').length,
  );

  protected readonly isSoleOwner = computed(
    () => this.callerRole() === 'OWNER' && this.ownerCount() === 1,
  );

  protected readonly canLeave = computed(() => {
    if (this.callerRole() === null || this.membersLoading() || this.membersError() !== null) {
      return false;
    }

    return !this.isSoleOwner();
  });

  ngOnInit(): void {
    this.load();
    this.loadMembers();
  }

  protected retry(): void {
    this.load();
  }

  protected retryMembers(): void {
    this.loadMembers();
  }

  protected memberLabel(count: number): string {
    return count === 1 ? '1 member' : `${count} members`;
  }

  protected roleLabel(role: WorkspaceRole): string {
    return ROLE_LABELS[role];
  }

  protected roleTone(role: WorkspaceRole): BadgeTone {
    return ROLE_TONES[role];
  }

  protected joinedLabel(joinedAt: string): string {
    return DATE_FORMAT.format(new Date(joinedAt));
  }

  protected isCurrentUser(member: WorkspaceMember): boolean {
    return member.userId === this.currentUserId();
  }

  protected canManage(member: WorkspaceMember): boolean {
    const caller = this.callerRole();

    if (caller === null || this.isCurrentUser(member)) {
      return false;
    }

    return ROLE_RANK[caller] > ROLE_RANK[member.role];
  }

  protected roleOptionsFor(member: WorkspaceMember): SelectOption[] {
    // Keep the member's current role in the list even when the caller cannot
    // grant it, otherwise a disabled select would render blank.
    const values = new Set<WorkspaceRole>(this.grantableRoles());
    values.add(member.role);

    return ROLE_ORDER.filter((role) => values.has(role)).map((role) => toRoleOption(role));
  }

  /**
   * A one-option select is a no-op: an ADMIN can remove a MEMBER but can only
   * grant MEMBER, so the row shows no role control at all.
   */
  protected canChangeRole(member: WorkspaceMember): boolean {
    return this.canManage(member) && this.roleOptionsFor(member).length > 1;
  }

  protected emailError(): string | null {
    const control = this.form.controls.email;

    if (!this.shouldShowError(control)) {
      return null;
    }

    return isEmailValid(control.value) ? null : 'Enter a valid email address.';
  }

  protected setAddRole(value: string): void {
    if (isWorkspaceRole(value) && this.grantableRoles().includes(value)) {
      this.addRole.set(value);
    }
  }

  protected addMember(): void {
    if (this.adding()) {
      return;
    }

    this.addSubmitted.set(true);
    this.addError.set(null);

    const control = this.form.controls.email;

    if (!isEmailValid(control.value)) {
      control.markAsTouched();
      return;
    }

    const email = control.value.trim();
    const workspaceId = this.workspaceId;

    if (!workspaceId) {
      return;
    }

    this.adding.set(true);

    this.workspaceService.addMember(workspaceId, email, this.addRole()).subscribe({
      next: (member) => {
        this.adding.set(false);
        this.form.reset();
        this.addSubmitted.set(false);
        this.addRole.set('MEMBER');
        this.members.update((members) => this.sortMembers([...members, member]));
        this.syncMemberCount(1);
      },
      error: (error: unknown) => {
        this.adding.set(false);
        this.addError.set(describeWorkspaceError(error, 'member'));
      },
    });
  }

  protected changeRole(member: WorkspaceMember, value: string): void {
    if (
      !isWorkspaceRole(value) ||
      value === member.role ||
      this.pendingUserId() !== null ||
      !this.grantableRoles().includes(value)
    ) {
      return;
    }

    const workspaceId = this.workspaceId;

    if (!workspaceId) {
      return;
    }

    const previousRole = member.role;

    // Optimistic: the select already shows the new value, so the row and the
    // optimistic state must agree. A failure puts the old role back.
    this.replaceMember({ ...member, role: value });
    this.pendingUserId.set(member.userId);
    this.memberError.set(null);

    this.workspaceService.changeRole(workspaceId, member.userId, value).subscribe({
      next: (updated) => {
        this.replaceMember(updated);
        this.pendingUserId.set(null);
      },
      error: (error: unknown) => {
        this.replaceMember({ ...member, role: previousRole });
        this.pendingUserId.set(null);
        this.memberError.set(describeWorkspaceError(error, 'member'));
      },
    });
  }

  protected askRemove(member: WorkspaceMember): void {
    this.confirmingUserId.set(member.userId);
  }

  protected cancelRemove(): void {
    this.confirmingUserId.set(null);
  }

  protected confirmRemove(member: WorkspaceMember): void {
    const workspaceId = this.workspaceId;

    if (!workspaceId || this.pendingUserId() !== null) {
      return;
    }

    this.pendingUserId.set(member.userId);
    this.memberError.set(null);

    this.workspaceService.removeMember(workspaceId, member.userId).subscribe({
      next: () => {
        this.pendingUserId.set(null);
        this.confirmingUserId.set(null);
        this.members.update((members) => members.filter((item) => item.userId !== member.userId));
        this.syncMemberCount(-1);
      },
      error: (error: unknown) => {
        this.pendingUserId.set(null);
        this.confirmingUserId.set(null);
        this.memberError.set(describeWorkspaceError(error, 'member'));
      },
    });
  }

  protected askLeave(): void {
    if (this.pendingUserId() !== null || this.leaving()) {
      return;
    }

    this.confirmingLeave.set(true);
  }

  protected cancelLeave(): void {
    this.confirmingLeave.set(false);
  }

  protected confirmLeave(): void {
    const workspaceId = this.workspaceId;
    const userId = this.currentUserId();

    if (!workspaceId || !userId || this.leaving() || this.pendingUserId() !== null) {
      return;
    }

    this.leaving.set(true);
    this.memberError.set(null);

    this.workspaceService.removeMember(workspaceId, userId).subscribe({
      next: () => {
        this.leaving.set(false);
        void this.router.navigateByUrl('/');
      },
      error: (error: unknown) => {
        this.leaving.set(false);
        this.confirmingLeave.set(false);
        this.memberError.set(describeWorkspaceError(error, 'member'));
      },
    });
  }

  private load(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.notFound.set(false);

    const id = this.workspaceId;

    if (!id) {
      // The route defines the parameter, so this is defensive only.
      this.loading.set(false);
      this.notFound.set(true);
      this.errorMessage.set(NOT_FOUND_MESSAGE);
      return;
    }

    this.workspaceService.get(id).subscribe({
      next: (workspace) => {
        this.workspace.set(workspace);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.notFound.set(isWorkspaceNotFound(error));
        this.errorMessage.set(describeWorkspaceError(error, 'detail'));
      },
    });
  }

  private loadMembers(): void {
    const id = this.workspaceId;

    if (!id) {
      this.membersLoading.set(false);
      return;
    }

    this.membersLoading.set(true);
    this.membersError.set(null);

    this.workspaceService.getMembers(id).subscribe({
      next: (members) => {
        this.members.set(members);
        this.membersLoading.set(false);
      },
      error: (error: unknown) => {
        this.membersLoading.set(false);
        this.membersError.set(describeWorkspaceError(error, 'member'));
      },
    });
  }

  /** Mirrors the API order: strongest role first (OWNER, ADMIN, MEMBER), then join date. */
  private sortMembers(members: WorkspaceMember[]): WorkspaceMember[] {
    return [...members].sort((left, right) => {
      const byRole = ROLE_RANK[right.role] - ROLE_RANK[left.role];
      return byRole !== 0 ? byRole : left.joinedAt.localeCompare(right.joinedAt);
    });
  }

  private replaceMember(updated: WorkspaceMember): void {
    this.members.update((members) =>
      this.sortMembers(
        members.map((member) => (member.userId === updated.userId ? updated : member)),
      ),
    );
  }

  private syncMemberCount(delta: number): void {
    this.workspace.update((workspace) =>
      workspace === null ? null : { ...workspace, memberCount: workspace.memberCount + delta },
    );
  }

  private canGrant(caller: WorkspaceRole, granted: WorkspaceRole): boolean {
    return ROLE_RANK[caller] > ROLE_RANK[granted] || (caller === 'OWNER' && granted === 'OWNER');
  }

  private shouldShowError(control: AbstractControl): boolean {
    return control.touched || this.addSubmitted();
  }
}
