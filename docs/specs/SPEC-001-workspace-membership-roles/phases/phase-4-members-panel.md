# Phase 4: Members panel and role-aware controls

**Status:** approved (user, 2026-11-12)
**Depends on:** phase 2, phase 3

## Goal

The workspace screen manages membership: list members, add an existing account by email, change a
role, remove a member or leave. Controls reflect the caller's role, but the server remains the only
authority. A reusable `select-field` primitive joins the design system.

## Files

### Create

- `frontend/src/app/shared/ui/select-field/select-field.ts`
- `frontend/src/app/shared/ui/select-field/select-field.html`
- `frontend/src/app/shared/ui/select-field/select-field.css`
- `frontend/src/app/shared/ui/select-field/select-field.spec.ts`

### Modify

- `frontend/src/app/core/workspaces/workspace.models.ts` — `WorkspaceMember`, `WorkspaceRole`
- `frontend/src/app/core/workspaces/workspace.service.ts` — `getMembers`, `addMember`,
  `changeRole`, `removeMember`
- `frontend/src/app/core/workspaces/workspace.service.spec.ts`
- `frontend/src/app/core/workspaces/workspace-errors.ts` — `403`, `409 LAST_OWNER`,
  `409 ALREADY_MEMBER`, `404 USER_NOT_FOUND`
- `frontend/src/app/features/workspaces/workspace-detail-page/*` — members panel
- `frontend/src/app/features/workspaces/workspace-list-page/*` — role label and tone aligned with the
  detail page (small consistency fix, disclosed)
- `docs/design-system.md` — `select-field` variants, usage, accessibility
- `README.md` — removed the stale "until the members panel lands" seed note (docs accuracy)

### Do not touch

- `backend/**`, `backend/prisma/**`, `package.json`, lockfiles, existing tokens

## Requirements

### `select-field` primitive

- Inputs: `label`, `id`, `options: { value, label }[]`, `value`, optional `hint`, `disabled`,
  `errorMessage`; output `valueChange`.
- Native `<select>` (no new dependency), visible label bound with `for`, `aria-describedby` for hint
  or error, focus ring from existing tokens, error styling consistent with `text-field`.
- Tested: renders options, emits change, shows error/hint, disabled.

### Members panel

- Table/list of members: display name, email, role badge, joined date.
- Caller's own row marked "(you)" and cannot change their own role.
- Add form: email `text-field` + role `select-field` (default `MEMBER`) + submit. Visible to
  `ADMIN` and `OWNER`; role options limited in the UI by the caller's role (UX only).
- Role changes via `select-field` rendered only where the caller may act; remove button with a
  confirmation step; a separate "Leave workspace" action for the caller's own membership.
- Disabled/pending states while a request is in flight; a failed request shows the mapped message
  (`403`, `404 USER_NOT_FOUND`, `409 ALREADY_MEMBER`, `409 LAST_OWNER`) without losing the list.
- Empty state: "No members yet" is unreachable (an owner exists) — instead handle "no other members".
- All controls have accessible names; the members table uses real table semantics or an equivalent
  list with headings.

### Tests

- Service: four new calls, envelope unwrapping, error mapping for the four codes.
- Detail page: members render, add success/failure, role change, remove confirmation, leave, and the
  role-based visibility matrix for `MEMBER` / `ADMIN` / `OWNER`.
- `select-field` spec.

## Acceptance criteria

- [ ] Every visible action maps to a server rule; hiding is convenience, not security.
- [ ] `403`, `409` and `404` responses surface readable messages and leave the page usable.
- [ ] Keyboard-only flow works: add member, change role, remove, leave.
- [ ] Design-system doc lists the new primitive and its states.

## Validation

All commands in the orchestration skill's list. Run `npm run test:db -w backend` only if backend
code changed (it should not).

## Notes for the implementer

Load the `frontend-feature` and `design-system` skills. Mirror `text-field` for API shape and CSS
naming. Do not encode the matrix as a second source of truth: derive allowed actions from the
caller's role with one small helper in the page and note that the server re-checks it.
