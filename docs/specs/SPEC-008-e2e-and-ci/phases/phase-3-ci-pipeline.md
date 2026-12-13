# Phase 3: CI pipeline

**Status:** validated
**Depends on:** Phases 1–2
**Last updated:** 2026-12-13 13:32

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

## Implementation

- `.github/workflows/ci.yml` runs on every push and pull request, cancels superseded runs per branch,
  and grants only `contents: read`. Node comes from `.nvmrc`; npm is cached.
- Three independent jobs:
  - **Quality** — `npm ci`, Prisma generate, `format:check`, `typecheck`, `lint`, `npm test`, `build`.
  - **Database tests** — a `postgres:18.6-alpine` service that creates `worknest_test`, health-checked
    with `pg_isready`; Prisma generate, then `npm run test:db -w backend`.
  - **Browser E2E** — a `postgres:18.6-alpine` service; `e2e-db.ts` creates `worknest_e2e_test` and
    applies migrations, then `npm run e2e` starts both servers and drives Chromium.
- Only Chromium is installed (`npx playwright install --with-deps chromium`). The Playwright HTML
  report and `test-results/` upload for seven days only when the job fails (`if: failure()`).
- `DATABASE_URL` is set per job. `prisma.config.ts` calls `env('DATABASE_URL')`, so `prisma generate`
  fails without it even though generation never connects. Quality points at an unused
  `worknest_ci_generate_only` name; the database job uses `worknest_test`; E2E uses
  `worknest_e2e_test`, which `e2e-server.ts` also prefers over its own default.
- `docs/testing.md` describes each layer, data isolation, the flake policy, the CI job map, local
  reproduction, and what CI does not prove. The README gains the E2E scripts, a CI section and a
  testing link.
- No application source, schema, or migration changed. One test was **relocated with user approval**
  after CI exposed a hidden database dependency (see the deviation below).

### CI failure history

1. Run `49108821956` (commit `f154ba9`): **failure**. All three jobs stopped at "Generate Prisma
   client" with `PrismaConfigEnvError: Cannot resolve environment variable: DATABASE_URL`. A GitHub
   runner has no `backend/.env`, which the Prisma config loads locally.
2. Run `49109163630` (commit `ebc6072`): Database tests and Browser E2E **succeeded**. Quality failed
   in `backend/src/app.test.ts:197`, expected `401` but received `500`. The limiter test sent real
   login requests; `authenticateUser` loads its client through `getPrismaClient()`, which reads
   `process.env`, so locally Docker answered and returned "no user", while the runner had no database
   and the query threw. The test had always depended on Docker.
3. Run `49109754437` (commit `d4044c9`): **success**, all three jobs.

### Recorded deviation — one approved test relocation

The phase said not to change test assertions to make CI green. Instead of relaxing the failing
assertion, the spoofed-header case moved from `app.test.ts` to
`backend/src/middleware/rate-limit.test.ts` and now runs against a stub `401` route. It keeps the same
spoofed-header assertion, adds a trusted-proxy case and a per-address spray case, and no longer needs
PostgreSQL. Real sign-in and its counters remain covered against a real database in
`src/test/db/auth.db.test.ts`. Coverage was preserved, not reduced; the user approved the move before
it was made.

## Acceptance criteria

- [x] The workflow is valid YAML with the expected triggers, service and steps.
- [x] The same commands pass locally in the documented order.
- [x] The workflow does not require a secret and does not publish anything.
- [x] Artifacts are uploaded only when a job fails.
- [x] The first GitHub Actions run is observed and recorded, or `NOT RUN` with the blocker.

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

### Results

| Step                          | Result | Evidence                                                                                   |
| ----------------------------- | ------ | ------------------------------------------------------------------------------------------ |
| Workflow YAML parse           | PASS   | `yaml.parse` → name `CI`, triggers `push`/`pull_request`, jobs `quality`/`database`/`e2e`  |
| `npm run format:check`        | PASS   | exit 0, "All matched files use Prettier code style!"                                       |
| `npm run typecheck`           | PASS   | exit 0, including `typecheck:e2e`                                                          |
| `npm run lint`                | PASS   | exit 0, "All files pass linting."                                                          |
| `npm test`                    | PASS   | exit 0; backend 9 files / 81 tests after the relocation, frontend 20 files / 170 tests     |
| `npm run test:db -w backend`  | PASS   | exit 0; 6 files / 143 tests against `worknest_test`                                        |
| `npm run build`               | PASS   | exit 0; backend `tsc` + Angular production bundle                                          |
| `npm run e2e`                 | PASS   | exit 0; 18 Chromium tests in 49.8 s after resetting `worknest_e2e_test`                    |
| GitHub run `49108821956`      | FAIL   | all jobs: missing `DATABASE_URL` at Prisma generate; fixed in `ebc6072`                    |
| GitHub run `49109163630`      | FAIL   | Database and Browser E2E pass; Quality fails at `app.test.ts:197` (401 vs 500); fixed next |
| GitHub run `49109754437`      | PASS   | Quality, Database tests and Browser E2E all `success` (93 s); head `d4044c9`               |
| Unit suite without a database | PASS   | backend tests pass with `DATABASE_URL` on a closed port `127.0.0.1:59999`                  |

## Notes for the implementer

- Keep jobs independent enough to read: quality (lint/unit/build), database, E2E. Duplicate
  `npm ci` is acceptable for clarity; do not build a matrix before there is a second runtime.
- A workflow file is not proof. The first run must be watched or recorded as unrun.
- Pricing note: the CI browser job installs Chromium on every run. A cache would speed it up, but it
  is not needed until job duration becomes a demonstrated problem.
