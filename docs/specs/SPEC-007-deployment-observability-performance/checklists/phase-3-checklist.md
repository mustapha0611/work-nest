# Phase 3 checklist

## Files

- [x] Only the files declared in the phase were created or modified.
- [x] No measurement dependency was added.

## Behavior

- [x] The seed is deterministic and idempotent.
- [x] The seed refuses production.
- [x] The load script authenticates once and measures four endpoints.
- [x] Failures make the script exit non-zero.
- [x] Results and plans are recorded with dataset size and environment.
- [x] The index decision follows the plan, not a hunch.

## Validation

- [x] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [x] `perf:seed` and `perf:load` output is pasted into the progress file.
- [x] `EXPLAIN` plans are pasted with the query they belong to.
- [x] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [x] No new dependency without approval.
- [x] No secrets, tokens, or passwords committed or logged.
- [x] Authorization enforced server-side (if the phase touches an API).
- [x] Tests cover success and failure paths; no test was weakened.
- [x] Migrations are additive and no applied migration was edited.
- [x] Architecture, API conventions, design system, or ADR updated if behavior changed.

## Sign-off

- Implementer: orchestrator
- Validator:
- Reviewer:
- User:
