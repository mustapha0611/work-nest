# Phase 2 checklist

## Files

- [x] Only the declared frontend files changed.

## Behavior

- [x] The tasks section lists, filters, creates and updates tasks.
- [x] Delete is hidden for a `MEMBER` and works for an `ADMIN`.
- [x] Archived projects are read-only.
- [x] Loading, empty, error and success states are handled.

## Validation

- [x] `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` pass — evidence attached.
- [x] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [x] No new dependency without approval.
- [x] Client-side hiding is UX only; the API remains authoritative.
- [x] Tests cover success and failure paths; no test was weakened.
- [x] Design tokens and shared components reused.

## Sign-off

- Implementer: orchestrator
- Validator: orchestrator (direct run)
- Reviewer: orchestrator (direct review)
- User: approved 2026-12-03
