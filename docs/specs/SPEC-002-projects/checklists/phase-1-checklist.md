# Phase 1 checklist

## Files

- [x] Only the declared `backend/src/modules/projects/` files, the DB test and the route mount changed.
- [x] No Prisma schema or migration change.

## Behavior

- [x] List, create, read, update, archive and restore work as specified.
- [x] Invalid input and boundary cases return the documented errors.
- [x] `MEMBER` reads; `ADMIN`/`OWNER` mutate.
- [x] Cross-workspace project ids are not found.

## Validation

- [x] Every command in the orchestration skill's "Validation commands" list passes — evidence attached.
- [x] `npm run test:db -w backend` includes `projects.db.test.ts`.
- [x] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [x] No new dependency without approval.
- [x] No secrets, tokens, or passwords committed or logged.
- [x] Authorization enforced server-side.
- [x] Tests cover success and failure paths; no test was weakened.
- [x] No applied migration was edited.

## Sign-off

- Implementer: orchestrator
- Validator: orchestrator (commands run directly; validator subagent unavailable)
- Reviewer: orchestrator
- User: approved 2026-12-02
