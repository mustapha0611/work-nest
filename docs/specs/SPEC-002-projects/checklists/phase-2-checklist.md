# Phase 2 checklist

## Files

- [x] Only the declared frontend files changed.

## Behavior

- [x] The projects section lists, filters, creates, archives and restores.
- [x] `MEMBER` sees no mutation controls.
- [x] The project detail route loads by id and handles 404.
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
- Validator: orchestrator (commands run directly; validator subagent unavailable)
- Reviewer: orchestrator
- User: approved 2026-12-02
