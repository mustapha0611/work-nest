# Phase 3: Workspace list, create form and routing

**Status:** approved (user, 2026-11-12)
**Depends on:** phase 1

## Goal

The signed-in entry screen is the workspace list: it shows the caller's workspaces with their role,
can create one, and opens a workspace screen showing its name and the caller's role. The M4
placeholder home page is gone.

## Files

### Create

- `frontend/src/app/core/workspaces/workspace.models.ts`
- `frontend/src/app/core/workspaces/workspace.service.ts`
- `frontend/src/app/core/workspaces/workspace.service.spec.ts`
- `frontend/src/app/core/workspaces/workspace-errors.ts`
- `frontend/src/app/features/workspaces/workspace-list-page/workspace-list-page.ts`
- `frontend/src/app/features/workspaces/workspace-list-page/workspace-list-page.html`
- `frontend/src/app/features/workspaces/workspace-list-page/workspace-list-page.css`
- `frontend/src/app/features/workspaces/workspace-list-page/workspace-list-page.spec.ts`
- `frontend/src/app/features/workspaces/workspace-detail-page/workspace-detail-page.ts`
- `frontend/src/app/features/workspaces/workspace-detail-page/workspace-detail-page.html`
- `frontend/src/app/features/workspaces/workspace-detail-page/workspace-detail-page.css`
- `frontend/src/app/features/workspaces/workspace-detail-page/workspace-detail-page.spec.ts`

### Modify

- `frontend/src/app/app.routes.ts` — `/` -> list (authGuard), `workspaces/:workspaceId` -> detail
  (authGuard)
- `frontend/src/app/core/auth/auth.service.ts` only if a sign-out helper must move; prefer no change

### Delete

- `frontend/src/app/features/home/home-page/*` (placeholder explicitly replaced in M5)

### Do not touch

- `backend/**`, `frontend/src/styles*`, `frontend/src/app/shared/ui/**` (phase 4 adds the primitive),
  `package.json`, lockfiles

## Requirements

### Service

- `WorkspaceService` owns the HTTP contract: `list(): Observable<WorkspaceSummary[]>`,
  `create(name: string): Observable<WorkspaceSummary>`, `get(id: string):
Observable<WorkspaceSummary>`. Unwrap `{ data }` in the service, never in a component.
- Components never inject `HttpClient`.
- `workspace-errors.ts` maps API error codes to user-facing messages and a boolean "not found" hint,
  mirroring `core/auth/auth-errors.ts`.

### List page

- Loads on init; states: loading, empty ("No workspaces yet. Create your first one."), error with a
  retry button, loaded list.
- Create form: `text-field` + `button`, trimmed name 2-80 chars, client validation message, submit
  disabled while pending, success appends/prepends the workspace and navigates into it.
- Each row links to `/workspaces/:id` and shows role via `badge` and a member count.
- Header offers sign-out, reusing `AuthService.logout`.
- No element flickers between signed-in and anonymous: the route is behind `authGuard`.

### Detail page

- Loads `get(id)`; states: loading, error, not-found (404 -> "Workspace not found, or you no longer
  have access."), loaded header with name, role badge, member count.
- Includes a "Back to workspaces" link. The members panel arrives in phase 4.

### Tests

- Service: envelope unwrapping, error code mapping.
- List page: loading, empty, error + retry, create success and validation failure.
- Detail page: loading, loaded, 404 state.
- Existing `home-page` spec is deleted with the component, not kept or skipped.

## Acceptance criteria

- [ ] `/` lists workspaces and creates them; `/workspaces/:id` shows the header.
- [ ] All four states are visible and keyboard reachable; form has an accessible label.
- [ ] Components contain no `HttpClient` and no role/authorization decisions.
- [ ] `features/home` and its spec are removed; no dangling route or import.

## Validation

All commands in the orchestration skill's list. The database suite is not required only because no
backend code changes; run it anyway if the phase touched anything under `backend/`.

## Notes for the implementer

Load the `frontend-feature` skill. Match `features/auth/login-page` (signal state, `@if` blocks,
OnPush) and `core/auth/auth.service` (service unwraps the envelope). Reuse `shared/ui/button`,
`badge`, `text-field`; new visual composition belongs in the feature's CSS using existing tokens.
