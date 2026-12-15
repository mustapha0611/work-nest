# Phase 1 checklist

## Files

- [x] Only the files declared in the phase were created or modified.
- [x] No file under `backend/src/modules/`, `frontend/src/`, `e2e/` or `backend/src/openapi/` was
      touched.
- [x] No applied migration was edited; only the new migration was reviewed and backfilled before
      application.

## Behavior

- [x] The phase goal is met: the schema, token helper and email transport exist, and no HTTP behavior
      changed.
- [x] `User.emailVerifiedAt` is nullable and the two new models match the spec.
- [x] The invitation unique key and indexes exist in the generated SQL.
- [x] Existing users are backfilled as verified by the new migration.
- [x] The outbox is bounded, per instance and recipient-filterable.
- [x] Invalid TTL and transport values are rejected by environment validation.
- [x] The seed marks both accounts verified and `e2e:db` still succeeds.

## Validation

- [x] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [x] `npm run db:migrate -w backend -- --name account_lifecycle` applied cleanly and the generated
      SQL was reviewed.
- [x] `npm run db:generate -w backend` succeeds.
- [x] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [x] No new dependency without approval.
- [x] No raw token is stored, logged or committed.
- [x] The migration is additive and no applied migration was edited.
- [x] Tests cover the token helper, outbox bounds/filtering and env validation.
- [x] No test was weakened.
- [x] Architecture, API conventions, design system, or ADR updated if behavior changed (not
      applicable in this phase; recorded in the phase notes).

## Sign-off

- Implementer: implementer subagent (Phase 1 brief)
- Validator: orchestrator run — validator subagent blocked by the provider's free usage limit; this
  deviation is recorded in `PROGRESS.md`
- Reviewer: reviewer subagent — PASS WITH CONCERNS; four required changes applied and re-validated
- User: approved 2026-12-15
