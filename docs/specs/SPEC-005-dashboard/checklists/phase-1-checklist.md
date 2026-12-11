# Phase 1 checklist

## Files

- [x] Only the declared workspaces and DB-test files changed.
- [x] No Prisma schema or migration change.

## Behavior

- [x] `GET /api/workspaces/:workspaceId/dashboard` returns `projectCounts`, `taskCounts` and
      `recentTasks`.
- [x] Counts and recent tasks use the membership gate's workspace id only.
- [x] Archived projects and soft-deleted tasks are excluded from live task data.
- [x] `overdue` means non-`DONE` with a due date before today in UTC.
- [x] Recent tasks are the five newest, ordered by `id desc`.
- [x] Empty workspace returns zeros and `[]`.
- [x] `404`, `401` and `400` cases behave like every other workspace route.

## Validation

- [x] Every validation command passes — evidence attached.
- [x] `test:db` includes the new dashboard cases.
- [x] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [x] No new dependency without approval.
- [x] No secrets committed or logged.
- [x] Authorization enforced server-side.
- [x] No test was weakened.

## Sign-off

- Implementer: orchestrator 2026-12-11
- Validator: orchestrator 2026-12-11
- Reviewer: orchestrator 2026-12-11
- User: pending approval
