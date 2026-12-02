# Phase 3: Docs and QA

**Status:** awaiting_approval
**Depends on:** Phases 1 and 2

## Goal

Tasks are documented as implemented, the permission matrix covers task actions, and an executable M7
QA guide exists with the API script verified and the UI cases marked `NOT RUN` until a human runs them.

## Files

### Create

- `docs/qa/M7-tasks.md`
- `docs/learning/09-tasks-and-soft-delete.md`
- `docs/learning/09-exercises.md`

### Modify

- `docs/permissions.md` — task action matrix.
- `docs/api-conventions.md` — task endpoints and error codes.
- `docs/architecture.md` — tasks module, project gate, soft delete.
- `docs/design-system.md` — tasks section pattern.
- `docs/learning/README.md` — index entry.
- `README.md` — status, usage and roadmap.
- `docs/specs/SPEC-003-tasks/PROGRESS.md` and checklists.

### Do not touch

- `backend/src` and `frontend/src` unless a validation failure requires a fix.

## Requirements

- Docs describe only behavior that exists and was verified.
- The QA guide follows `docs/qa/_template.md` and runs under Windows PowerShell 5.1.
- The API script is executed end-to-end; its codes are recorded in the evidence log.
- Every SKIP names what was not run and why.

## Acceptance criteria

- [x] Permissions, API conventions and architecture mention tasks.
- [x] Learning note explains project-scoped resources, soft delete and assignee validation.
- [x] QA guide has setup, UI cases, API checks, accessibility, cleanup and an evidence log.
- [x] The API script was run and its results recorded.
- [x] All validation commands pass.

## Validation

```text
npm run typecheck
npm run lint
npm test
npm run build
npm run format:check
npm run test:db -w backend
```
