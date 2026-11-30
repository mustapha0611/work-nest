# Phase 5 checklist

## Files

- [x] Only seed, docs and learning files changed.
- [x] No `backend/src` or `frontend/src` change.

## Behavior

- [x] Seed is idempotent, development-only, and prints both accounts.
- [x] Docs describe only implemented behavior.
- [x] Learning notes explain the concepts and link to the matrix instead of duplicating it.

## Validation

- [x] Every command in the orchestration skill's list passes - evidence attached.
- [x] `npm run test:db -w backend` passes - evidence attached.
- [x] Manual browser smoke is either performed with evidence or reported as SKIP with a reason.

## Iron rules

- [x] No new dependency.
- [x] No secret committed; the dev password is already public in the README.
- [x] Tests unchanged; none weakened.
- [x] No migration was edited.

## Sign-off

- Implementer: orchestrator (docs, QA guide, seed verification)
- Validator: validator subagent (2026-11-26; format fix re-validated)
- Reviewer: orchestrator (reviewer subagent unavailable: free usage limit)
- User: approved 2026-11-30; browser smoke delegated to `docs/qa/M5-workspaces.md`
