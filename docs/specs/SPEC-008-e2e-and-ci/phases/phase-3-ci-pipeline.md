# Phase 3: CI pipeline

**Status:** pending
**Depends on:** Phases 1–2

## Goal

Make the quality gate automatic: every push and pull request runs the same format, typecheck, lint,
unit, database, build and E2E checks a developer runs locally, with PostgreSQL as a service and the
Playwright report kept when a job fails.

## Files

### Create

- `.github/workflows/ci.yml` — quality, database and E2E jobs.

### Modify

- `README.md` — CI badge or link and the local reproduction commands.
- `docs/testing.md` — what CI runs, what it does not, and how to read a failure.
- `docs/specs/SPEC-008-e2e-and-ci/PROGRESS.md` and this phase file.

### Do not touch

- Application source, schema, migrations, or test assertions to make CI green.

## Requirements

- Trigger on `push` and `pull_request`.
- PostgreSQL 18.6 service with a health check; database credentials limited to the job.
- Steps: checkout, Node 24 from `.nvmrc`, `npm ci`, Prisma generate, format, typecheck, lint, unit
  tests, DB tests, build, E2E.
- Install only Chromium with `npx playwright install --with-deps chromium`.
- Upload `playwright-report/` and `test-results/` on failure with a short retention.
- No repository secret beyond the automatic token.
- A failure names the job and step; logs are readable without downloading artifacts.

## Acceptance criteria

- [ ] The workflow is valid YAML with the expected triggers, service and steps.
- [ ] The same commands pass locally in the documented order.
- [ ] The workflow does not require a secret and does not publish anything.
- [ ] Artifacts are uploaded only when a job fails.
- [ ] The first GitHub Actions run is observed and recorded, or `NOT RUN` with the blocker.

## Validation

```text
npm run format:check
npm run typecheck
npm run lint
npm test
npm run test:db -w backend
npm run build
npm run e2e
```

Plus a structural review of `.github/workflows/ci.yml` and, if `gh` is authenticated, the first run's
conclusion and job list.

## Notes for the implementer

- Keep jobs independent enough to read: quality (lint/unit/build), database, E2E. Duplicate
  `npm ci` is acceptable for clarity; do not build a matrix before there is a second runtime.
- A workflow file is not proof. The first run must be watched or recorded as unrun.
