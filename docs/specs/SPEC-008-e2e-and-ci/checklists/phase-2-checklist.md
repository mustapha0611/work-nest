# Phase 2 checklist

## Files

- [x] Only the declared journey, support and config files were created or modified.
- [x] Application source, schema and migrations are untouched.

## Behavior

- [x] Authentication, workspace, project, task, authorization and keyboard journeys exist.
- [x] Each test creates uniquely named data.
- [x] One sign-in per role is reused through storage state.
- [x] A member refusal is proven in the UI and at the API boundary.
- [x] Cross-workspace access returns `404` or `403`, never data.
- [x] Sign-out revokes the session.
- [x] No retries hide a flaky result.

## Validation

- [x] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [x] `npm run e2e` output is recorded for every spec file.
- [x] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [x] No new dependency without approval.
- [x] No secrets, tokens, or passwords committed or logged.
- [x] Authorization enforced server-side (if the phase touches an API).
- [x] Tests cover success and failure paths; no test was weakened.
- [x] Migrations are additive and no applied migration was edited.
- [x] Architecture, API conventions, design system, or ADR updated if behavior changed.

## Sign-off

- Implementer: orchestrator (2026-12-12)
- Validator: orchestrator (three consecutive E2E runs plus the full gate; evidence in `PROGRESS.md`)
- Reviewer: orchestrator (self-review; independent review deferred to Phase 4 docs gate)
- User: pending
