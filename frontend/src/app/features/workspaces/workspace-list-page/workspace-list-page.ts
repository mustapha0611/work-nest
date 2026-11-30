import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import {
  type AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { describeWorkspaceError } from '../../../core/workspaces/workspace-errors';
import { WorkspaceService } from '../../../core/workspaces/workspace.service';
import type { WorkspaceRole, WorkspaceSummary } from '../../../core/workspaces/workspace.models';
import { Badge, type BadgeTone } from '../../../shared/ui/badge/badge';
import { Button } from '../../../shared/ui/button/button';
import { TextField } from '../../../shared/ui/text-field/text-field';

const NAME_MESSAGE = 'Enter a workspace name (2 to 80 characters).';

/**
 * Labels and tones match the detail page. Duplicated deliberately: two small
 * maps are cheaper than a shared module until a third screen needs them.
 */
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

/** The API trims before validating, so the client must measure the same value. */
function isNameValid(value: string): boolean {
  const name = value.trim();
  return name.length >= 2 && name.length <= 80;
}

/**
 * The signed-in entry screen: the caller's workspaces plus a create form.
 *
 * Every state comes from the API. The page never decides whether the caller may
 * enter a workspace; it renders the list the server already filtered and lets
 * `/workspaces/:workspaceId` answer 404 for a workspace it cannot read.
 */
@Component({
  selector: 'wn-workspace-list-page',
  imports: [ReactiveFormsModule, RouterLink, Badge, Button, TextField],
  templateUrl: './workspace-list-page.html',
  styleUrl: './workspace-list-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkspaceListPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly workspaceService = inject(WorkspaceService);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  protected readonly form = this.formBuilder.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
  });

  protected readonly user = this.auth.user;
  protected readonly workspaces = signal<WorkspaceSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly creating = signal(false);
  protected readonly createError = signal<string | null>(null);
  protected readonly submitted = signal(false);
  protected readonly signingOut = signal(false);
  protected readonly signOutError = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected retryLoad(): void {
    this.load();
  }

  protected nameError(): string | null {
    const control = this.form.controls.name;

    if (!this.shouldShowError(control)) {
      return null;
    }

    return isNameValid(control.value) ? null : NAME_MESSAGE;
  }

  protected submit(): void {
    if (this.creating()) {
      return;
    }

    this.submitted.set(true);
    this.createError.set(null);

    const control = this.form.controls.name;

    // Validators see the raw value; the API sees the trimmed one. "   " passes
    // `required` yet is rejected by `z.string().trim().min(2)`, so the trimmed
    // length decides whether a round trip is worth making.
    if (!isNameValid(control.value)) {
      control.markAsTouched();
      return;
    }

    this.creating.set(true);

    this.workspaceService.create(control.value.trim()).subscribe({
      next: (workspace) => {
        this.creating.set(false);
        this.form.reset();
        this.submitted.set(false);
        // Keep the list truthful if navigation is cancelled by a guard.
        this.workspaces.update((items) => [workspace, ...items]);
        void this.router.navigateByUrl(`/workspaces/${workspace.id}`);
      },
      error: (error: unknown) => {
        this.creating.set(false);
        this.createError.set(describeWorkspaceError(error, 'create'));
      },
    });
  }

  protected signOut(): void {
    if (this.signingOut()) {
      return;
    }

    this.signingOut.set(true);
    this.signOutError.set(null);

    this.auth.logout().subscribe({
      next: () => {
        this.signingOut.set(false);
        void this.router.navigateByUrl('/login');
      },
      error: () => {
        this.signingOut.set(false);
        this.signOutError.set('Could not sign out. Check the API and try again.');
      },
    });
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

  private load(): void {
    this.loading.set(true);
    this.loadError.set(null);

    // An HttpClient observable completes after one emission, so no teardown is
    // needed for a page-lifetime request like this.
    this.workspaceService.list().subscribe({
      next: (workspaces) => {
        this.workspaces.set(workspaces);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(describeWorkspaceError(error, 'list'));
        this.loading.set(false);
      },
    });
  }

  private shouldShowError(control: AbstractControl): boolean {
    return control.touched || this.submitted();
  }
}
