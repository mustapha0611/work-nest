# Phase 1 checklist

## Files

- [x] Only the declared pagination, project, task and DB-test files changed.
- [x] No Prisma schema or migration change.

## Behavior

- [x] Both list endpoints accept `q`, `limit` and `cursor` and return `nextCursor`.
- [x] Two pages contain every row exactly once, newest first.
- [x] Search matches title/name and description, case-insensitively.
- [x] Scope is applied before search and pagination.
- [x] Deleted tasks never appear.
- [x] Invalid `q`, `limit` or `cursor` returns `400 INVALID_REQUEST`.

## Validation

- [x] Every validation command passes — evidence attached.
- [x] `test:db` includes the new paging and search cases.
- [x] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [x] No new dependency without approval.
- [x] No secrets committed or logged.
- [x] Authorization enforced server-side.
- [x] No test was weakened.

## Sign-off

- Implementer: orchestrator 2026-12-03
- Validator: orchestrator 2026-12-03
- Reviewer: orchestrator 2026-12-03
- User: pending approval
