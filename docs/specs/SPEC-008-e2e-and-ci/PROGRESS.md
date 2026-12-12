# Progress: SPEC-008

**Status legend:** `pending` · `in_progress` · `impl_done` · `validated` · `reviewed` ·
`awaiting_approval` · `approved` · `blocked`

**Cycle:** one implement → validate → review pass that ends in FAIL. Reset to `0/3` on approval and
on user-directed re-implementation. Three failed cycles → `blocked`.

## Summary

| Phase | Status    | Cycles | Last agent   | Notes                                                         |
| ----- | --------- | ------ | ------------ | ------------------------------------------------------------- |
| 1     | validated | 0/3    | orchestrator | Playwright foundation, isolated E2E database and a smoke test |
| 2     | pending   | 0/3    | —            | Browser journeys for auth, data and authorization             |
| 3     | pending   | 0/3    | —            | GitHub Actions pipeline                                       |
| 4     | pending   | 0/3    | —            | ADR, testing docs, learning note, QA and final validation     |

Overall: **in_progress** (2026-12-12). Phase 1 implemented, validated and self-reviewed; awaiting
user sign-off before Phase 2.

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

**Status:** pending
**Cycles:** 0/3
**Last updated:** 2026-12-12

#### Implementation

- Pending.

### Phase 3: CI pipeline

**Status:** pending
**Cycles:** 0/3
**Last updated:** 2026-12-12

#### Implementation

- Pending.

### Phase 4: Documentation, ADR and QA

**Status:** pending
**Cycles:** 0/3
**Last updated:** 2026-12-12

#### Implementation

- Pending.

## Validation history

| Date       | Phase | Step                   | Result  | Notes                                      |
| ---------- | ----- | ---------------------- | ------- | ------------------------------------------ |
| 2026-12-12 | 1     | `npm run typecheck`    | PASS    | exit 0, includes `typecheck:e2e`           |
| 2026-12-12 | 1     | `npm run lint`         | PASS    | exit 0                                     |
| 2026-12-12 | 1     | `npm test`             | PASS    | exit 0; backend 79/8, frontend 170/20      |
| 2026-12-12 | 1     | `npm run build`        | PASS    | exit 0; backend + Angular production build |
| 2026-12-12 | 1     | `npm run format:check` | PASS    | exit 0                                     |
| 2026-12-12 | 1     | `npm run test:db`      | PASS    | exit 0; 143 tests / 6 files                |
| 2026-12-12 | 1     | `npm run e2e:db`       | PASS    | exit 0; migrate, truncate, seed            |
| 2026-12-12 | 1     | `npm run e2e`          | PASS    | exit 0; 3 Chromium tests in 15.9 s         |
| 2026-12-12 | 1     | Database-name guard    | PASS    | dev database URL refused with exit 1       |
| 2026-12-12 | 1     | GitHub Actions run     | NOT RUN | Workflow is Phase 3; no run attempted      |
