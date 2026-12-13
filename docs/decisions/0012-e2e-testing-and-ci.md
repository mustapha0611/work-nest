# ADR 0012: Browser end-to-end tests and a three-job CI pipeline

- Status: Accepted
- Date: 2026-12-13

## Context

Unit and database tests cover services, validation, tenancy and HTTP handlers, but nothing exercised
the actual browser contract: the login form, the `HttpOnly` cookie, the route guards, a reload, a
role-dependent control, keyboard focus. Both the M10 and M11 QA guides left those paths `NOT RUN`
because they needed a person with a browser. At the same time the quality gate was remembered rather
than enforced: a commit could merge without format, typecheck, lint, tests or build ever running.

The goal is narrow and testable:

- prove the browser → Angular → proxy → Express → PostgreSQL seams before a release;
- run the same commands locally and in CI, so a red job is reproducible;
- make a failing browser run diagnosable from the CI page without a second run;
- never risk the development or integration database.

## Decision

### Suite shape

- **Playwright with Chromium only.** The suite drives the real Angular dev server on `:4300`, which
  proxies `/api` to Express on `:3100`, which uses PostgreSQL. No mocked HTTP and no component-only
  shortcuts on these paths.
- **One worker, `fullyParallel: false`, `retries: 0`.** Tests mutate shared workspace data, and the
  sign-in limiter is per account. Parallel scheduling would make results order-dependent; a retry
  would turn an intermittent defect into a green check with no explanation.
- **A setup project signs in once per role** (`demo` and `teammate`) and saves `storageState`. The
  sign-in limiter allows five attempts per account per 15 minutes; one run makes four demo sign-ins
  (setup, smoke, auth, keyboard), so a per-test login would exhaust it.
- **Every test creates uniquely named data** through the UI or typed API helpers. No test depends on
  another test's leftovers, and repeated runs do not collide.
- **`NODE_ENV=test` and HTTP.** The development cookie is not `Secure`, which is what lets the suite
  run on localhost. The production `Secure` cookie remains a TLS deployment case.
- **Two disposable databases.** Database integration tests use `worknest_test`; browser tests use
  `worknest_e2e_test`. Both names must end in `_test`, enforced by a shared guard, because both
  harnesses truncate tables.
- **The E2E database is created, migrated, truncated and seeded per run** by
  `backend/scripts/e2e-db.ts`, through the normal Prisma CLI. `e2e-server.ts` sets the environment
  before importing `server.ts`, so a direct run cannot fall back to the development database.
- **Fresh servers per run** (`reuseExistingServer: false`) and explicit `127.0.0.1` binding. A stale
  API process would keep in-memory limiter counters; `localhost` can resolve to both `::1` and
  `127.0.0.1`, which produced a real `ECONNREFUSED` during development.

### Continuous integration

- `.github/workflows/ci.yml` triggers on every push and pull request, cancels superseded runs per
  branch, and grants only `contents: read`.
- Three independent jobs, because each failure should name its own layer:
  - **Quality** — Prisma generate, format, typecheck, lint, unit tests, build.
  - **Database tests** — a `postgres:18.6-alpine` service, then `npm run test:db -w backend`.
  - **Browser E2E** — a PostgreSQL service, `e2e-db.ts`, Chromium install, `npm run e2e`.
- **PostgreSQL is a health-checked service container**, not an external service. Credentials are
  throwaway and scoped to the job. **No repository secret is required.**
- **Only Chromium is installed** (`npx playwright install --with-deps chromium`).
- **`DATABASE_URL` is set per job.** `prisma.config.ts` calls `env('DATABASE_URL')`, so
  `prisma generate` fails on a runner with no `.env`, even though generation never connects.
- **The Playwright report and `test-results/` upload only on failure**, for seven days.
- **CI runs the same commands a developer runs.** `docs/testing.md` lists them in the same order; a
  local pass proves the commands, and an observed GitHub run proves the workflow.

## Alternatives considered

- **Cypress instead of Playwright.** Comparable feature set, but Playwright's projects, `storageState`
  and multiple browser engines fit the one-login-per-role design directly, and the team had already
  approved `@playwright/test` as the single new dependency.
- **Component tests only (Angular TestBed).** Cheap and useful, but they mock HTTP and the router, so
  they cannot prove the cookie, the guard redirect, the proxy or a reload. They remain the right tool
  for component behaviour; they are not a substitute for this layer.
- **Run E2E against the development database.** Fastest to start, but a truncate or a unique-name
  collision would erase or pollute local work. The `_test` suffix guard exists to make that mistake
  loud.
- **Reuse one database for unit, DB and E2E tests.** Less setup, but suites would serialise and a
  browser failure could poison integration data. Separate names keep failures attributable.
- **Multiple browsers in CI.** Costs install time and runtime and has no demonstrated defect to
  justify it. The trigger is a browser-specific bug or a stated cross-browser requirement.
- **Multiple workers.** Faster, but requires per-worker accounts and independent data. The suite is
  small enough that one worker is not the bottleneck.
- **Retries.** Hide intermittent defects. The flake policy is fix-or-report; a web-first assertion,
  a request wait or a deterministic fixture is the remedy.
- **A CI-only script or a hosted E2E service.** A script nobody can run locally is not evidence, and
  a hosted service adds a secret and a vendor without removing any of the work.
- **Cache the Chromium download immediately.** Premature; the E2E job completes in about 90 seconds.
  Revisit when install time is a measured complaint.

## Consequences

- A real browser now proves sign-in, cookie persistence, guard redirects, role-dependent UI, CRUD
  journeys, API refusals and keyboard focus. Browser regressions fail before merge.
- The pipeline is visible: run `49109754437` passed Quality, Database tests and Browser E2E. The
  earlier failures are part of the record because they found two real configuration defects: a
  missing `DATABASE_URL` and a unit test that silently needed PostgreSQL.
- The repository gained one dependency (`@playwright/test@1.66.0`, approved), an `e2e/` tree, three
  root scripts and a workflow. No application feature, API contract, schema or migration changed.
- CI has no branch-protection setting in code. Making the checks required is a repository setting the
  owner applies outside this change.
- What remains manual is explicit in the [M12 QA guide](../qa/M12-e2e-and-ci.md): production HTTPS
  and the `Secure` cookie, Firefox and WebKit, automated accessibility scanning, visual regression,
  performance budgets under CI, and the production Docker images.
- The E2E suite is a single-worker smoke-plus-journeys layer, not a load test. The measured
  performance baseline stays in [performance.md](../performance.md).
