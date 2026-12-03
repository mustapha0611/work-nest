# Phase 1 checklist

## Files

- [x] Only the declared task files, `project-access.ts`, `express.d.ts` and the route mount changed.
- [x] No Prisma schema or migration change.

## Behavior

- [x] List, create, read, update and soft delete work as specified.
- [x] Filters narrow the list and deleted tasks never appear.
- [x] `MEMBER` creates and updates; only `ADMIN`/`OWNER` delete.
- [x] Cross-project and cross-workspace ids return `404`.
- [x] An assignee outside the workspace is rejected.
- [x] Archived projects reject mutations.

## Validation

- [x] Every command in the orchestration skill's "Validation commands" list passes — evidence attached.
- [x] `npm run test:db -w backend` includes `tasks.db.test.ts`.
- [x] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [x] No new dependency without approval.
- [x] No secrets, tokens, or passwords committed or logged.
- [x] Authorization enforced server-side.
- [x] Tests cover success and failure paths; no test was weakened.
- [x] No applied migration was edited.

## Sign-off

- Implementer: orchestrator
- Validator: orchestrator (direct run)
- Reviewer: orchestrator (direct review)
- User: approved 2026-12-03
