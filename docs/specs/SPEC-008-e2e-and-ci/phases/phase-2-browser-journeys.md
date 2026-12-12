# Phase 2: Browser journeys

**Status:** validated
**Depends on:** Phase 1

## Goal

Turn the smoke wiring into a small, trustworthy browser suite that covers the paths a human has been
asked to run by hand: authentication, workspace and project lifecycle, task work, role refusals, and
a keyboard-only sign-in.

## Files

### Create

- `e2e/support/fixtures.ts` — role storage states, unique-name helper, API request context.
- `e2e/auth.spec.ts` — redirect, failed sign-in, success, reload, sign-out.
- `e2e/workspaces.spec.ts` — create, list, open, empty dashboard.
- `e2e/projects.spec.ts` — create, validation, archive and restore.
- `e2e/tasks.spec.ts` — create, filter, status update, soft delete.
- `e2e/authorization.spec.ts` — member cannot create a project; direct API refusal; cross-workspace
  access fails.
- `e2e/keyboard.spec.ts` — Tab/Enter sign-in with visible focus.

### Modify

- `playwright.config.ts` — setup project and storage-state projects.
- `docs/specs/SPEC-008-e2e-and-ci/PROGRESS.md` and this phase file.

### Do not touch

- Application source, schema, migrations, or the Phase 1 database script except for a real defect.

## Requirements

- Each test creates uniquely named workspaces/projects/tasks; no test relies on another's data.
- At most one sign-in per role per run, through a setup project and `storageState`.
- The authorization test proves the API refuses the action, not only that the button is absent.
- The keyboard test uses Tab and Enter only, and asserts a visible focus indicator.
- No retries. A flaky test is fixed or reported with its cause.

## Acceptance criteria

- [x] All six journey files run against the isolated E2E database.
- [x] A `MEMBER` gets a visible refusal in the UI and a `403` from the API.
- [x] Cross-workspace access returns `404` or `403`, never data.
- [x] Sign-out revokes the session: the protected route redirects to `/login`.
- [x] The keyboard path completes without a mouse.
- [x] `npm run e2e` is green on a clean database.

## Validation

```text
npm run e2e
npm run typecheck
npm run lint
npm test
npm run build
npm run format:check
```

## Notes for the implementer

- Read the M5–M9 QA guides for the exact UI labels and expected states.
- Prefer role-based Playwright locators (`getByRole`, `getByLabel`) over CSS selectors.
- Keep each spec readable: a short test name that states the behavior, not the implementation.
