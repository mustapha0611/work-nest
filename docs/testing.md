# Testing

WorkNest uses four layers. Each one answers a question the others cannot, and each runs with a
different cost.

| Layer    | Tool                                    | Database            | Command                      |
| -------- | --------------------------------------- | ------------------- | ---------------------------- |
| Unit     | Vitest (backend), Angular test builder  | none                | `npm test`                   |
| Database | Vitest + Supertest                      | `worknest_test`     | `npm run test:db -w backend` |
| Browser  | Playwright + Chromium                   | `worknest_e2e_test` | `npm run e2e`                |
| Manual   | QA guides in [`docs/qa/`](qa/README.md) | development         | see each guide               |

## Unit tests

`npm test` runs the backend Vitest suite, then the Angular unit tests. It never touches a database,
so it stays fast and needs no Docker. Use it for pure functions, services with mocked HTTP, guards,
components and validation helpers.

## Database tests

`npm run test:db -w backend` migrates `worknest_test` and runs `*.db.test.ts`. These tests exercise
real Prisma queries, constraints, transactions and HTTP handlers against PostgreSQL. The URL comes
from `TEST_DATABASE_URL`, falls back to `backend/.env`, and must end in `_test`; the harness refuses
anything else because it truncates every table between cases.

Start the container first:

```powershell
docker compose up -d --wait
npm run test:db -w backend
```

## Browser tests

`npm run e2e` prepares `worknest_e2e_test`, starts the API on `:3100` and the Angular dev server on
`:4300`, and drives Chromium through the real UI, proxy, API and database.

- One worker, `fullyParallel: false`, `retries: 0`. Tests mutate shared data and the sign-in limiter is
  per account, so scheduling must not decide the result.
- A setup project signs in once per role and saves `e2e/.auth/*.json`; journeys reuse that cookie.
- Every test creates uniquely named workspaces, projects and tasks. No test depends on another test's
  leftovers.
- The suite runs with `NODE_ENV=test`, which keeps the session cookie non-`Secure` over HTTP.

Useful commands:

```powershell
npm run e2e:db   # create, migrate, truncate and seed the E2E database only
npm run e2e      # the database step, then the browser suite
npm run e2e:ui   # the database step, then the Playwright UI
```

Ports `3100` and `4300` belong to the suite. `reuseExistingServer` is `false`, so another process on
either port is a clear failure rather than a stale result.

## Flake policy

A failing test is fixed or reported. Retries are not configured, because a retry turns an
intermittent defect into a green check with no explanation. If a test depends on timing, the fix is a
web-first assertion (`expect(locator).toBeVisible()`), a request wait, or a deterministic fixture —
not a longer sleep.

## Continuous integration

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs on every push and pull request:

| Job            | What it runs                                                           |
| -------------- | ---------------------------------------------------------------------- |
| Quality        | format check, typecheck, lint, unit tests, production build            |
| Database tests | `worknest_test` service, Prisma generate, `npm run test:db -w backend` |
| Browser E2E    | `worknest_e2e_test`, Chromium install, `npm run e2e`                   |

Each job uses Node from `.nvmrc`, `npm ci`, and a PostgreSQL 18.6 service container with an
ephemeral password. No repository secret is required; the workflow only reads the repository.

When the E2E job fails, its Playwright HTML report and `test-results/` are uploaded for seven days.
Open the failed job first, then the `playwright-report` artifact for traces, screenshots and the
failing locator.

### Reproduce CI locally

```powershell
npm ci
npm run db:generate -w backend
npm run format:check
npm run typecheck
npm run lint
npm test
npm run test:db -w backend
npm run build
npx playwright install chromium
npm run e2e
```

Docker must be running for the database and browser commands. The workflow is the same sequence; a
local pass proves the commands, not that GitHub executed the workflow.

### What CI does not prove

- Firefox and WebKit; only Chromium is installed.
- The production `Secure` cookie over HTTPS; E2E deliberately runs the development cookie over HTTP.
- Automated accessibility scanning, visual regression or performance budgets.
- The production Docker images; the build job compiles the apps, and image checks remain in the
  deployment QA guide.

### Why every job sets `DATABASE_URL`

`prisma.config.ts` calls `env('DATABASE_URL')` when Prisma loads the config, so `prisma generate`
fails on a runner with no `backend/.env` even though generation never connects. The Quality job points
at an unused name so a stray query cannot reach a real database; the other jobs use their own test
database. This is configuration, not a CI-only script.

### Making the gate mandatory

The workflow runs, but GitHub only blocks a merge on it if the repository marks the jobs as required
checks in branch protection. That is a repository setting outside this file; the workflow itself
cannot enforce it.

## Related reading

- [ADR 0012](decisions/0012-e2e-testing-and-ci.md) — why Chromium only, one worker, no retries, and
  a separate `_test` database.
- [Learning note 14](learning/14-e2e-and-ci.md) — the browser seams a unit test cannot prove and the
  two CI failures that exposed configuration problems.
- [M12 QA guide](qa/M12-e2e-and-ci.md) — the manual cases that remain, each marked `NOT RUN` until
  someone runs it.
