# Phase 3: Docs and QA

**Status:** awaiting_approval
**Depends on:** Phases 1 and 2

## Goal

The project feature is documented as implemented, the permission matrix covers project actions, and
an executable M6 QA guide exists with the API script verified and the UI cases marked `NOT RUN`
until a human runs them.

## Files

### Create

- `docs/qa/M6-projects.md`

### Modify

- `docs/permissions.md` — project action matrix.
- `docs/api-conventions.md` — project endpoints and error codes.
- `docs/architecture.md` — projects module.
- `docs/design-system.md` — any new project UI pattern.
- `docs/learning/README.md` and a new learning note plus exercises.
- `README.md` / roadmap if milestone status is tracked there.
- `docs/specs/SPEC-002-projects/PROGRESS.md` and checklists.

### Do not touch

- `backend/src` and `frontend/src` unless a validation failure requires a fix.

## Requirements

- Docs describe only behavior that exists and was verified.
- The QA guide follows `docs/qa/_template.md` and runs under Windows PowerShell 5.1.
- The API script is executed end-to-end; its codes are recorded in the evidence log.
- Every SKIP names what was not run and why.

## Acceptance criteria

- [ ] Permissions, API conventions and architecture mention projects.
- [ ] Learning note explains project scoping and archive-vs-delete.
- [ ] QA guide has setup, UI cases, API checks, accessibility, cleanup and evidence log.
- [ ] The API script was run and its results recorded.
- [ ] All validation commands pass.

## Validation

```text
npm run typecheck
npm run lint
npm test
npm run build
npm run format:check
npm run test:db -w backend
```
