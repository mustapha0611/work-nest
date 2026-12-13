# Progress: SPEC-008

**Status legend:** `pending` · `in_progress` · `impl_done` · `validated` · `reviewed` ·
`awaiting_approval` · `approved` · `blocked`

**Cycle:** one implement → validate → review pass that ends in FAIL. Reset to `0/3` on approval and
on user-directed re-implementation. Three failed cycles → `blocked`.

## Summary

| Phase | Status    | Cycles | Last agent   | Notes                                                         |
| ----- | --------- | ------ | ------------ | ------------------------------------------------------------- |
| 1     | validated | 0/3    | orchestrator | Playwright foundation, isolated E2E database and a smoke test |
| 2     | validated | 0/3    | orchestrator | Browser journeys for auth, data and authorization             |
| 3     | validated | 0/3    | orchestrator | GitHub Actions pipeline, green on run 49109754437             |
| 4     | validated | 0/3    | orchestrator | ADR, testing docs, learning note, QA and final validation     |

Overall: **awaiting_approval** (2026-12-13). All four phases are implemented and validated, the final
gate passes, and CI run 49109754437 is green. User sign-off is the remaining step.

## Phase details

### Phase 1: E2E foundation

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-12 15:22

#### Implementation

- Added `@playwright/test@1.66.0` as a root devDependency (user-approved). Root `package.json` gained
  `"type": "module"` so `playwright.config.ts` and `e2e/env.ts` load as ESM.
- `playwright.config.ts`: `testDir: ./e2e`, base URL `http://localhost:4300`, one worker,
  `fullyParallel: false`, `retries: 0`, Chromium only, trace/screenshot on failure, HTML report on
  failure. `webServer` entries start the API (`:3100/api/health`) and the Angular dev server (`:4300`)
  and are reused locally but never in CI.
- `e2e/env.ts`: shared ports/URLs and the default E2E database URL, overridable with
  `E2E_DATABASE_URL`.
- `e2e/tsconfig.json`: strict NodeNext config for the Playwright config and specs; wired into
  `npm run typecheck`.
- `e2e/smoke.spec.ts`: three wiring cases — signed-out redirect, successful seeded sign-in, wrong
  password error.
- `backend/scripts/e2e-db.ts`: asserts the database name ends with `_test` through the existing
  `assertIsTestDatabase` guard, creates the database through `pg` when missing, applies migrations
  with the Prisma CLI, truncates application tables, and runs the development seed. The CLI is
  invoked as `process.execPath` + the resolved `prisma/build/index.js` because spawning the Windows
  `npx.cmd` shim fails with `EINVAL`.
- `backend/scripts/e2e-server.ts`: sets `NODE_ENV=test`, `PORT=3100`, `APP_ORIGIN` and the E2E
  `DATABASE_URL` before a dynamic import of `src/server.ts`, so a direct run cannot fall back to the
  development database or port.
- `frontend/proxy.e2e.conf.json` plus a `frontend` `e2e` serve script on port 4300 proxying `/api`
  to 3100.
- Root scripts `e2e:db`, `e2e`, `e2e:ui`; backend scripts `dev:e2e`, `e2e:db`; `.env.example`
  documents the optional `E2E_DATABASE_URL`.
- No file under `backend/src/` or `frontend/src/`, and no Prisma schema or migration, was modified.

#### Validation

| Step                    | Result | Evidence                                                                                                       |
| ----------------------- | ------ | -------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`     | PASS   | exit 0; backend, frontend and `tsc -p e2e/tsconfig.json --noEmit` all clean                                    |
| `npm run lint`          | PASS   | exit 0; backend ESLint clean, frontend "All files pass linting."                                               |
| `npm test`              | PASS   | exit 0; backend 8 files / 79 tests, frontend 20 files / 170 tests                                              |
| `npm run build`         | PASS   | exit 0; backend `tsc` + Angular production bundle generated                                                    |
| `npm run format:check`  | PASS   | exit 0; "All matched files use Prettier code style!"                                                           |
| `npm run test:db`       | PASS   | exit 0; 6 files / 143 tests against `worknest_test`                                                            |
| `npm run e2e:db`        | PASS   | exit 0; database exists, 2 migrations applied, data truncated, both demo accounts seeded                       |
| `npm run e2e`           | PASS   | exit 0; 3 Chromium tests passed in 15.9 s (`smoke.spec.ts`), after E2E database reset and seed                 |
| Database-name guard     | PASS   | `E2E_DATABASE_URL` pointed at `worknest` → exit 1, `Refusing to run database tests against "worknest"…_test`   |
| Application-source diff | PASS   | `git status` lists only `e2e/`, `backend/scripts/`, `frontend/proxy.e2e.conf.json`, package manifests and docs |

#### Review

| Category                 | Result  | Evidence                                                                                                                                        |
| ------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Correctness              | PASS    | Setup script is idempotent; repeated `npm run e2e` runs reset and reseed; E2E server env is set before the dynamic import.                      |
| Security & authorization | PASS    | E2E database is isolated by name guard; `NODE_ENV=test` keeps the non-Secure development cookie over HTTP; no secret or token logged.           |
| API contract             | N/A     | No endpoint or DTO changed.                                                                                                                     |
| Tests                    | PASS    | Smoke covers a redirect, a success path and a failure path; no test weakened; no retries configured.                                            |
| Design system            | N/A     | No UI or token changed.                                                                                                                         |
| Cross-feature impact     | PASS    | Root `"type": "module"` and the new scripts do not alter app runtime; full unit, DB and build gates still pass.                                 |
| Maintainability          | PASS    | Configuration is shared through `e2e/env.ts`; E2E server bootstrap is one explicit script; scripts follow existing `perf-seed.ts` style.        |
| Docs / ADR               | CONCERN | ADR 0012, `docs/testing.md`, QA guide and README updates are deliberately Phase 4; Phase 1 only documents `E2E_DATABASE_URL` in `.env.example`. |

#### SKIPs and concerns

- **SKIP — Firefox and WebKit.** Not installed and not run. Chromium proves the wiring; adding engines
  needs a browser-specific defect or a stated cross-browser requirement (spec out-of-scope).
- **SKIP — production `Secure` cookie over HTTPS.** Not run. The local stack is HTTP, so E2E runs
  `NODE_ENV=test`; the production cookie path stays a TLS deployment QA case.
- **SKIP — GitHub Actions.** No workflow exists yet (Phase 3), so no CI run was observed. It will be
  recorded as `NOT RUN` until a real run is seen.
- **CONCERN — local browser revision.** The machine had Chromium revision 1243 cached; Playwright
  1.66.0 needs 1259, installed with `npx playwright install chromium`. CI must install its own
  browser (Phase 3).
- **CONCERN — package manager shim.** `npx.cmd` fails with `EINVAL` when spawned from Node on
  Windows; the setup script resolves the Prisma CLI and runs it with `process.execPath`. Documented
  inline so it is not "fixed" back.

### Phase 2: Browser journeys

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-12 15:44

#### Implementation

- `e2e/support/fixtures.ts`: seeded credentials, storage-state paths, a `uniqueName` helper and typed
  API helpers for workspaces, members, projects and tasks. Every test creates the data it needs.
- `e2e/support/auth.setup.ts`: a setup project signs in once per role through `POST /api/auth/login`
  and saves `e2e/.auth/demo.json` and `e2e/.auth/teammate.json`. This keeps the per-account sign-in
  limiter (five attempts per 15 minutes) well below its window.
- `playwright.config.ts`: a `setup` project and a `chromium` project that depends on it. Both web
  servers now bind and are addressed as `127.0.0.1`; `reuseExistingServer` is `false`, so an earlier
  API process cannot keep stale limiter counters.
- `e2e/auth.spec.ts`: redirect, invalid credentials, successful sign-in, reload persistence and
  sign-out revocation.
- `e2e/workspaces.spec.ts`: create a workspace through the form and open it (owner badge, empty
  overview), then list an API-created workspace and survive a reload.
- `e2e/projects.spec.ts`: create and open a project, reject a one-character name, archive and restore
  through the active/archived filter.
- `e2e/tasks.spec.ts`: create a task with priority, change status and filter by it, soft-delete and
  prove the API no longer lists or returns it.
- `e2e/authorization.spec.ts`: a `MEMBER` sees no admin forms and receives `403 FORBIDDEN` from the
  API; a non-member receives `404 WORKSPACE_NOT_FOUND` for another workspace.
- `e2e/keyboard.spec.ts`: Tab order, a computed visible focus ring and sign-in with Enter.
- `.gitignore` and `.prettierignore` exclude generated `e2e/.auth/` state.
- No application source, schema, migration or assertion in an existing test was changed. The Phase 1
  smoke spec is unchanged.

#### Validation

| Step                   | Result | Evidence                                                              |
| ---------------------- | ------ | --------------------------------------------------------------------- |
| `npm run typecheck`    | PASS   | exit 0; backend, frontend and E2E TypeScript clean                    |
| `npm run lint`         | PASS   | exit 0; backend ESLint and frontend lint clean                        |
| `npm test`             | PASS   | exit 0; backend 8 files / 79 tests, frontend 20 files / 170 tests     |
| `npm run build`        | PASS   | exit 0; backend and Angular production build                          |
| `npm run format:check` | PASS   | exit 0; all matched files use Prettier                                |
| `npm run test:db`      | PASS   | exit 0; 6 files / 143 tests                                           |
| `npm run e2e` (run 1)  | PASS   | exit 0; 18 tests in 1.2 min including server startup                  |
| `npm run e2e` (run 2)  | PASS   | exit 0; 18 tests in 30.0 s                                            |
| `npm run e2e` (run 3)  | PASS   | exit 0; 18 tests in 30.0 s after setting `reuseExistingServer: false` |

The 18 tests are the setup project plus 17 Chromium journeys across seven spec files.

#### Review

| Category                 | Result  | Evidence                                                                                                                      |
| ------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Correctness              | PASS    | Three consecutive runs pass on a freshly reset database; setup saves a separate state per role; each test uses unique names.  |
| Security & authorization | PASS    | `MEMBER` gets no admin form and `403 FORBIDDEN`; a non-member gets `404 WORKSPACE_NOT_FOUND`; the browser never sees a token. |
| API contract             | PASS    | Tests assert the documented `201`/`200`/`204`, the `{ data: ... }` envelope and the `{ error: { code } }` shape.              |
| Tests                    | PASS    | Success, validation, refusal and boundary paths are covered; `retries: 0`; no existing assertion changed.                     |
| Design system            | PASS    | Keyboard journey asserts a visible focus ring on the submit button; role-based locators are used.                             |
| Cross-feature impact     | PASS    | Only E2E config, specs, scripts and ignore files changed; unit, DB and build gates remain green.                              |
| Maintainability          | PASS    | Shared helpers centralize selectors/data; specs read as behavior; storage state avoids repeated logins.                       |
| Docs / ADR               | CONCERN | ADR 0012, `docs/testing.md`, learning note 14 and the M12 QA guide are Phase 4 work.                                          |

#### SKIPs and concerns

- **SKIP — Firefox and WebKit.** Not installed or run. Chromium covers the seams; another engine needs
  a demonstrated defect or a cross-browser requirement.
- **SKIP — production `Secure` cookie over HTTPS.** Not run; E2E runs `NODE_ENV=test` over HTTP.
- **SKIP — automated accessibility scan (axe) and visual regression.** Out of scope; the keyboard
  journey checks focus behavior manually, not an audit engine.
- **SKIP — GitHub Actions.** No workflow exists yet (Phase 3), so no run was observed.
- **CONCERN — one transient infrastructure failure.** A run after the first journeys landed failed
  several tests with `ECONNREFUSED ::1:4300` after nine passes; the dev server had become
  unreachable. The harness now binds and addresses `127.0.0.1` explicitly and starts fresh servers
  every run. Three subsequent runs passed with no retries.
- **CONCERN — sign-in budget.** One run makes four successful demo sign-ins (setup, smoke, auth,
  keyboard), below the per-account limit of five. Any new test that signs in as the demo account must
  offset another, or the limiter must become test-aware.
- **CONCERN — Windows focus quirk.** Headless Chromium delivers the first Tabs to browser chrome. The
  keyboard spec clicks the empty brand panel to move focus into the document, then completes the form
  entirely by keyboard; the comment records why.

### Phase 3: CI pipeline

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-13 13:32

#### Implementation

- `.github/workflows/ci.yml` runs on every push and pull request, cancels superseded runs per branch,
  and grants only `contents: read`. Node comes from `.nvmrc`; npm is cached.
- Three independent jobs: Quality (`npm ci`, Prisma generate, format, typecheck, lint, unit tests,
  build), Database tests (`worknest_test` service, Prisma generate, `test:db`), and Browser E2E
  (`worknest_e2e_test` created by `e2e-db.ts`, Chromium install, `npm run e2e`).
- PostgreSQL 18.6 service containers are health-checked with `pg_isready`. Credentials are throwaway
  and scoped to the job; no repository secret is used.
- `DATABASE_URL` is set per job because `prisma.config.ts` calls `env('DATABASE_URL')`, which fails
  `prisma generate` when absent. Quality uses an unused name; the other jobs use their own database.
- A failed E2E job uploads `playwright-report/` and `test-results/` for seven days.
- `docs/testing.md` documents layers, isolation, flake policy, the CI map, local reproduction and
  what CI does not prove. The README adds the E2E scripts, CI section and testing link.
- One test was relocated with user approval after CI exposed a hidden PostgreSQL dependency; see the
  phase file's recorded deviation.

#### Validation

| Step                          | Result | Evidence                                                                 |
| ----------------------------- | ------ | ------------------------------------------------------------------------ |
| Workflow YAML parse           | PASS   | `yaml.parse` → `CI`, `push`/`pull_request`, `quality`/`database`/`e2e`   |
| `npm run format:check`        | PASS   | exit 0                                                                   |
| `npm run typecheck`           | PASS   | exit 0, including `typecheck:e2e`                                        |
| `npm run lint`                | PASS   | exit 0                                                                   |
| `npm test`                    | PASS   | exit 0; backend 9 files / 81 tests, frontend 20 files / 170 tests        |
| `npm run test:db -w backend`  | PASS   | exit 0; 6 files / 143 tests                                              |
| `npm run build`               | PASS   | exit 0; backend + Angular production bundle                              |
| `npm run e2e`                 | PASS   | exit 0; 18 Chromium tests in 49.8 s                                      |
| Unit suite without a database | PASS   | backend tests pass with `DATABASE_URL` on a closed port                  |
| GitHub run `49108821956`      | FAIL   | every job: missing `DATABASE_URL` at Prisma generate; fixed in `ebc6072` |
| GitHub run `49109163630`      | FAIL   | Database and Browser E2E pass; Quality fails at `app.test.ts:197`; fixed |
| GitHub run `49109754437`      | PASS   | Quality, Database tests and Browser E2E all `success`; head `d4044c9`    |

#### Review

| Category                 | Result  | Evidence                                                                                                             |
| ------------------------ | ------- | -------------------------------------------------------------------------------------------------------------------- |
| Correctness              | PASS    | The same commands run locally and in CI; each job owns its database; the third observed run is green.                |
| Security & authorization | PASS    | `contents: read`, no secret, job-scoped throwaway credentials, no artifact on success; no token or password printed. |
| API contract             | N/A     | No endpoint or DTO changed.                                                                                          |
| Tests                    | PASS    | Coverage preserved after the approved relocation; the suite no longer needs Docker to pass on a runner.              |
| Design system            | N/A     | No UI or token changed.                                                                                              |
| Cross-feature impact     | PASS    | Workflow and docs only in the final diff; unit, DB, build and E2E gates remain green.                                |
| Maintainability          | PASS    | Three readable jobs, no matrix before a second runtime, duplicated `npm ci` accepted for clarity.                    |
| Docs / ADR               | CONCERN | ADR 0012, learning note 14 and the M12 QA guide are Phase 4; `docs/testing.md` already carries the operational map.  |

#### SKIPs and concerns

- **SKIP — Firefox and WebKit.** CI installs and runs Chromium only.
- **SKIP — production `Secure` cookie over HTTPS.** E2E runs `NODE_ENV=test` over HTTP.
- **SKIP — accessibility scanning, visual regression and performance budgets.** Out of scope.
- **SKIP — production Docker images.** The quality job builds the apps; image checks stay in the
  deployment QA guide.
- **CONCERN — Node 20 action annotation.** `actions/checkout@v4` and `actions/setup-node@v4` are forced
  onto Node 24 with a deprecation annotation. It did not affect the run; bumping the actions is a
  small follow-up.
- **CONCERN — browser install cost.** Chromium is downloaded on every E2E run. Caching is deferred
  until job duration is a demonstrated problem.
- **CONCERN — one approved deviation.** A limiter test moved from `app.test.ts` to
  `middleware/rate-limit.test.ts`; recorded in the phase file and checklist.

### Phase 4: Documentation, ADR and QA

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-13

#### Implementation

- ADR 0012 records the suite shape, the three CI jobs, disposable databases, storage state, no
  retries, alternatives, consequences and what the gate does not prove.
- `docs/testing.md` maps the four test layers, data isolation, the flake policy, the CI job table,
  local reproduction, the `DATABASE_URL` requirement, branch protection and related reading.
- Learning note 14 explains the browser-only seams, the `_test` guard, determinism choices and the two
  real CI failures. Learning exercises 14 are reversible experiments on the same ideas.
- The M12 QA guide lists 15 cases; automated cases are marked from the final run, manual cases remain
  `NOT RUN` with reasons.
- README and architecture now describe the suite and CI as delivered, with the M12 roadmap row,
  testing section, `e2e/` boundary, E2E scripts and ADR 0012 links.
- Indexes link ADR 0012, learning note 14 and the M12 QA guide. No application code, schema,
  migration or test assertion changed in this phase.

#### Validation

| Step                     | Result | Evidence                                                             |
| ------------------------ | ------ | -------------------------------------------------------------------- |
| `npm run format:check`   | PASS   | exit 0                                                               |
| `npm run typecheck`      | PASS   | exit 0, including `typecheck:e2e`                                    |
| `npm run lint`           | PASS   | exit 0                                                               |
| `npm test`               | PASS   | exit 0; backend 9 files / 81 tests, frontend 20 files / 170 tests    |
| `npm run test:db`        | PASS   | exit 0; 6 files / 143 tests                                          |
| `npm run build`          | PASS   | exit 0                                                               |
| `npm run e2e` (1)        | PASS   | exit 0; 18 tests in 50.1 s                                           |
| `npm run e2e` (2)        | PASS   | exit 0; 18 tests in 48.6 s                                           |
| Name guard               | PASS   | development database URL refused with exit 1 and an explicit message |
| Relative links           | PASS   | 126 links checked, 0 dead                                            |
| GitHub run `49109754437` | PASS   | all three jobs `success`                                             |

#### Review

| Category                 | Result | Evidence                                                                                               |
| ------------------------ | ------ | ------------------------------------------------------------------------------------------------------ |
| Correctness              | PASS   | Commands, ports, job names and database names match the implementation.                                |
| Security & authorization | PASS   | Docs state no secret, job-scoped credentials, the `_test` guard, and what is never logged.             |
| API contract             | N/A    | No endpoint or DTO changed.                                                                            |
| Tests                    | PASS   | Full gate green; two consecutive E2E runs; QA gaps explicit and no unrun case called a pass.           |
| Design system            | N/A    | No UI or token changed.                                                                                |
| Cross-feature impact     | PASS   | Phase 4 touches only docs and indexes; the application and workflow are unchanged after the green run. |
| Maintainability          | PASS   | One ADR, one note plus exercises, one QA guide and index links; no duplicated testing narrative.       |
| Docs / ADR               | PASS   | ADR, testing map, learning note, QA guide, README and architecture are consistent.                     |

#### SKIPs and concerns

- **SKIP — Firefox and WebKit, production HTTPS, axe, visual regression and CI performance budgets.**
  Out of scope; each is a named `NOT RUN` case in the M12 QA guide.
- **SKIP — production Docker images.** Covered by the M11 guide; CI builds the apps, not the images.
- **SKIP — CI failure artifact observation.** Both failed runs stopped before Chromium, so no browser
  report exists to inspect. QA-006 stays `NOT RUN`.
- **SKIP — branch protection.** A repository setting, not code; QA-015 stays `NOT RUN`.
- **CONCERN — Node 20 action annotation.** `actions/checkout@v4` and `actions/setup-node@v4` are
  forced onto Node 24 with a deprecation annotation; harmless, but worth bumping later.
- **CONCERN — Chromium download per run.** Caching is deferred until install time is a real problem.

## Validation history

| Date       | Phase | Step                   | Result  | Notes                                       |
| ---------- | ----- | ---------------------- | ------- | ------------------------------------------- |
| 2026-12-12 | 1     | `npm run typecheck`    | PASS    | exit 0, includes `typecheck:e2e`            |
| 2026-12-12 | 1     | `npm run lint`         | PASS    | exit 0                                      |
| 2026-12-12 | 1     | `npm test`             | PASS    | exit 0; backend 79/8, frontend 170/20       |
| 2026-12-12 | 1     | `npm run build`        | PASS    | exit 0; backend + Angular production build  |
| 2026-12-12 | 1     | `npm run format:check` | PASS    | exit 0                                      |
| 2026-12-12 | 1     | `npm run test:db`      | PASS    | exit 0; 143 tests / 6 files                 |
| 2026-12-12 | 1     | `npm run e2e:db`       | PASS    | exit 0; migrate, truncate, seed             |
| 2026-12-12 | 1     | `npm run e2e`          | PASS    | exit 0; 3 Chromium tests in 15.9 s          |
| 2026-12-12 | 1     | Database-name guard    | PASS    | dev database URL refused with exit 1        |
| 2026-12-12 | 1     | GitHub Actions run     | NOT RUN | Workflow is Phase 3; no run attempted       |
| 2026-12-12 | 2     | `npm run typecheck`    | PASS    | exit 0, includes `typecheck:e2e`            |
| 2026-12-12 | 2     | `npm run lint`         | PASS    | exit 0                                      |
| 2026-12-12 | 2     | `npm test`             | PASS    | exit 0; backend 79/8, frontend 170/20       |
| 2026-12-12 | 2     | `npm run build`        | PASS    | exit 0                                      |
| 2026-12-12 | 2     | `npm run format:check` | PASS    | exit 0                                      |
| 2026-12-12 | 2     | `npm run test:db`      | PASS    | exit 0; 143 tests / 6 files                 |
| 2026-12-12 | 2     | `npm run e2e` (1)      | PASS    | exit 0; 18 tests                            |
| 2026-12-12 | 2     | `npm run e2e` (2)      | PASS    | exit 0; 18 tests; stability check           |
| 2026-12-12 | 2     | `npm run e2e` (3)      | PASS    | exit 0; 18 tests; fresh-server check        |
| 2026-12-13 | 3     | Workflow YAML parse    | PASS    | 3 jobs, push and pull_request triggers      |
| 2026-12-13 | 3     | `npm run format:check` | PASS    | exit 0                                      |
| 2026-12-13 | 3     | `npm run typecheck`    | PASS    | exit 0, includes `typecheck:e2e`            |
| 2026-12-13 | 3     | `npm run lint`         | PASS    | exit 0                                      |
| 2026-12-13 | 3     | `npm test`             | PASS    | exit 0; backend 81/9, frontend 170/20       |
| 2026-12-13 | 3     | `npm run test:db`      | PASS    | exit 0; 143 tests / 6 files                 |
| 2026-12-13 | 3     | `npm run build`        | PASS    | exit 0                                      |
| 2026-12-13 | 3     | `npm run e2e`          | PASS    | exit 0; 18 tests in 49.8 s                  |
| 2026-12-13 | 3     | Unit tests, no DB      | PASS    | closed-port `DATABASE_URL`, backend 81/9    |
| 2026-12-13 | 3     | GitHub run 49108821956 | FAIL    | missing `DATABASE_URL` at Prisma generate   |
| 2026-12-13 | 3     | GitHub run 49109163630 | FAIL    | limiter test 401 vs 500; DB and E2E passed  |
| 2026-12-13 | 3     | GitHub run 49109754437 | PASS    | Quality, Database, Browser E2E all success  |
| 2026-12-13 | 4     | `npm run format:check` | PASS    | exit 0                                      |
| 2026-12-13 | 4     | `npm run typecheck`    | PASS    | exit 0, includes `typecheck:e2e`            |
| 2026-12-13 | 4     | `npm run lint`         | PASS    | exit 0                                      |
| 2026-12-13 | 4     | `npm test`             | PASS    | exit 0; backend 81/9, frontend 170/20       |
| 2026-12-13 | 4     | `npm run test:db`      | PASS    | exit 0; 143 tests / 6 files                 |
| 2026-12-13 | 4     | `npm run build`        | PASS    | exit 0                                      |
| 2026-12-13 | 4     | `npm run e2e` (1)      | PASS    | exit 0; 18 tests in 50.1 s                  |
| 2026-12-13 | 4     | `npm run e2e` (2)      | PASS    | exit 0; 18 tests in 48.6 s                  |
| 2026-12-13 | 4     | Name guard             | PASS    | development URL refused with exit 1         |
| 2026-12-13 | 4     | Relative links         | PASS    | 126 links checked, 0 dead                   |
| 2026-12-13 | 4     | GitHub run 49109754437 | PASS    | already recorded in Phase 3                 |
| 2026-12-13 | 4     | GitHub run 49111312015 | PASS    | `main` at `c3b02da`, all three jobs success |
