# Phase 1 checklist

## Files

- [x] Only the declared files were created or modified.
- [x] No application source file changed.

## Behavior

- [x] The E2E database is isolated and its name ends in `_test`.
- [x] The setup script refuses a non-test database.
- [x] `npm run e2e` starts both servers and passes the smoke journey.
- [x] The suite does not depend on pre-existing development data.
- [x] `npm run typecheck` includes the E2E TypeScript.

## Validation

- [x] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [x] `npm run e2e:db` and `npm run e2e` output is recorded.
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
- Validator: orchestrator (commands re-run 2026-12-12; evidence in `PROGRESS.md`)
- Reviewer: orchestrator (self-review; independent review deferred to Phase 4 docs gate)
- User: pending
