# Progress: SPEC-006

**Status legend:** `pending` · `in_progress` · `impl_done` · `validated` · `reviewed` ·
`awaiting_approval` · `approved` · `blocked`

**Cycle:** one implement → validate → review pass that ends in FAIL. Reset to `0/3` on approval and
on user-directed re-implementation. Three failed cycles → `blocked`.

## Summary

| Phase | Status            | Cycles | Last agent   | Notes                                            |
| ----- | ----------------- | ------ | ------------ | ------------------------------------------------ |
| 1     | awaiting_approval | 0/3    | orchestrator | OpenAPI foundation, health and auth operations   |
| 2     | awaiting_approval | 0/3    | orchestrator | Workspaces, projects, tasks and dashboard paths  |
| 3     | awaiting_approval | 0/3    | orchestrator | Security review and fixes                        |
| 4     | awaiting_approval | 0/3    | orchestrator | Accessibility review and fixes                   |
| 5     | awaiting_approval | 0/3    | orchestrator | Docs, ADR, learning note 12 and the M10 QA guide |

Overall: **awaiting_approval** (2026-12-11).

## Phase details

### Phase 1: OpenAPI foundation

**Status:** awaiting_approval
**Cycles:** 0/3
**Last updated:** 2026-12-11

#### Implementation

- Added `@asteasolutions/zod-to-openapi@9.1.0` and `swagger-ui-express@5.0.1` (with
  `@types/swagger-ui-express@4.1.8`) as exact pins; lockfile synced.
- Created `backend/src/openapi/`: `constants.ts`, `responses.ts`, `schemas.ts`, `registry.ts`,
  `document.ts`, `docs-router.ts`, and `paths/health.ts` + `paths/auth.ts`.
- Mounted the docs router first in `backend/src/routes/index.ts`, under `/api`, so
  `/api/openapi.json` is always served and `/api/docs` is gated by `NODE_ENV`.
- Registry is built per app instance; the cookie security scheme reads
  `env.SESSION_COOKIE_NAME`.

#### Validation

| Step                       | Result | Evidence                                                |
| -------------------------- | ------ | ------------------------------------------------------- |
| Backend typecheck          | PASS   | `npm run typecheck -w backend`, 2026-12-11              |
| OpenAPI tests              | PASS   | `npx vitest run src/openapi/openapi.test.ts` — 15 tests |
| Development /docs and JSON | PASS   | QA-001 to QA-005 in the M10 QA guide                    |

#### Review

| Category        | Result | Evidence                                                              |
| --------------- | ------ | --------------------------------------------------------------------- |
| Correctness     | PASS   | 3.1.0 document, relative `/api` server, configured cookie scheme      |
| Security        | PASS   | JSON has no secret; UI route is absent in production (test)           |
| Maintainability | PASS   | Path modules per domain; shared components; no module-level singleton |

#### SKIPs and concerns

- No `registry.register(...)`/`extendZodWithOpenApi`: native `.meta({ id })` is sufficient and avoids
  an API-wide monkey-patch.
- Production UI gating is verified by a test, not a deployed process; a manual production run is
  `NOT RUN` until M11 has an image.

### Phase 2: Endpoint coverage

**Status:** awaiting_approval
**Cycles:** 0/3
**Last updated:** 2026-12-11

#### Implementation

- Added `paths/workspaces.ts`, `paths/projects.ts`, `paths/tasks.ts` and registered them.
- Reused the real request schemas; response components mirror the DTOs, including the dashboard's
  five-row cap and the archived-project 409 on task mutations.
- `openapi.test.ts` compares the emitted operations with an explicit 23-operation list in both
  directions, asserts query parameters, 201/204/409 coverage, and scans for secrets.

#### Validation

| Step                 | Result | Evidence                                                      |
| -------------------- | ------ | ------------------------------------------------------------- |
| Backend typecheck    | PASS   | `npm run typecheck`, 2026-12-11                               |
| Lint                 | PASS   | `npm run lint`                                                |
| Full test suite      | PASS   | Backend 47, frontend 169 at the time of this phase            |
| Production build     | PASS   | `npm run build`                                               |
| Manual route compare | PASS   | 23 routes in `modules/**/*.routes.ts` match the expected list |

#### Review

| Category          | Result | Evidence                                                             |
| ----------------- | ------ | -------------------------------------------------------------------- |
| Completeness      | PASS   | Every mounted operation appears; no stray operation                  |
| Contract accuracy | PASS   | Params (`q`, `cursor`, `limit`, filters) and statuses match handlers |
| Security          | PASS   | No `passwordHash`, `sessionToken` or cookie value in the document    |

#### SKIPs and concerns

- Express 5 does not expose mount paths, so there is no router-walk drift test. The explicit list is
  a hand-maintained oracle; adding an endpoint requires updating it.

### Phase 3: Security review

**Status:** awaiting_approval
**Cycles:** 0/3
**Last updated:** 2026-12-11

#### Implementation

- Wrote `docs/reviews/security-M10.md`: assets, actors, trust boundaries, 21 verified controls, and
  findings F1–F12 with severity and status.
- Fixed F2: `loadEnv` now refuses a production process with an http `APP_ORIGIN` or the development
  `DATABASE_URL`.
- Fixed F5: every `/api` response carries `Cache-Control: no-store`, including errors.
- Fixed F6: `express.json` 413 now maps to `PAYLOAD_TOO_LARGE` instead of a logged 500.
- Added tests: `env.test.ts` +4 cases, `app.test.ts` +3 cases.
- Applied the non-breaking part of `npm audit fix` (cross-spawn 7.1.2, css-what 8.1.0,
  @eslint/config-array 0.23.7, minimatch 11.0.12).

#### Validation

| Step                   | Result | Evidence                                                   |
| ---------------------- | ------ | ---------------------------------------------------------- |
| Backend typecheck      | PASS   | `npm run typecheck -w backend`                             |
| Targeted tests         | PASS   | `env.test.ts`, `app.test.ts`, `openapi.test.ts` — 35 tests |
| Full suite after fixes | PASS   | Backend 53, frontend 170 (phase 5)                         |
| `npm audit --omit=dev` | 3 high | Prisma/`effect` chain, recorded as F1; not auto-fixed      |

#### Review

| Category            | Result | Evidence                                                  |
| ------------------- | ------ | --------------------------------------------------------- |
| Authentication      | PASS   | Uniform 401s, timing equalisation, expiry, revocation     |
| Authorization       | PASS   | Membership and project gates; object-level tests          |
| Input/headers       | PASS   | Zod boundaries, 100 KB body limit, helmet, CORS allowlist |
| Findings discipline | PASS   | Every finding has a severity, status and trigger          |

#### SKIPs and concerns

- F1 (Prisma CLI/`effect` in the production graph), F3 (`TRUST_PROXY`), F4 (shared limiter), F9
  (session pruning) and the dev-tooling advisories are deferred to M11. See the review for triggers.
- No penetration test, proxy test or multi-instance run. These are reasoned from code and recorded as
  limitations.

### Phase 4: Accessibility review

**Status:** awaiting_approval
**Cycles:** 0/3
**Last updated:** 2026-12-11

#### Implementation

- Wrote `docs/reviews/accessibility-M10.md`: screen inventory, WCAG 2.2 AA table, computed contrast
  ratios, findings A11Y-1–A11Y-6.
- Fixed A11Y-1: every page route declares a `title`; `app.routes.spec.ts` proves it.
- Fixed A11Y-2: member-removal, project-archive, task-delete confirmations and four empty states use
  `role="status"`.
- Fixed A11Y-3: the task count is `role="status" aria-atomic="true"`.
- Extended component specs to assert the rendered roles.

#### Validation

| Step               | Result | Evidence                                               |
| ------------------ | ------ | ------------------------------------------------------ |
| Frontend tests     | PASS   | 20 files, 170 tests                                    |
| Typecheck and lint | PASS   | `npm run typecheck`, `npm run lint` (phase 5)          |
| Production build   | PASS   | `npm run build` (phase 5)                              |
| Contrast           | PASS   | Computed ratios; all text ≥ 4.5:1, borders/focus ≥ 3:1 |

#### Review

| Category                 | Result  | Evidence                                                         |
| ------------------------ | ------- | ---------------------------------------------------------------- |
| Semantics                | PASS    | Landmarks, heading order, accessible names, native controls      |
| Keyboard and focus       | PASS    | Native controls; global `:focus-visible`; no custom key handlers |
| Status messages          | PASS    | Loading/status, errors/alert, confirmations and counts polite    |
| Reflow and screen reader | NOT RUN | Recorded as QA-016 to QA-022                                     |

#### SKIPs and concerns

- A11Y-4 (focus after client-side navigation) is deferred until a manual keyboard/screen-reader pass.
- A11Y-6 (reflow, 320 px, 400% zoom) is CSS-reasoned, not browser-run; `NOT RUN` in the QA guide.

### Phase 5: Docs and QA

**Status:** awaiting_approval
**Cycles:** 0/3
**Last updated:** 2026-12-11

#### Implementation

- Created ADR 0009, learning note 12 and its exercises, and the M10 QA guide.
- Updated `docs/api-conventions.md`, `docs/architecture.md`, `docs/design-system.md`, `README.md` and
  the three index READMEs.
- Updated this progress file, the SPEC phase table, every phase status and the phase checklists.

#### Validation

| Step                         | Result | Evidence                                                            |
| ---------------------------- | ------ | ------------------------------------------------------------------- |
| `npm run format:check`       | PASS   | `prettier --check .` — "All matched files use Prettier code style!" |
| `npm run typecheck`          | PASS   | backend and frontend, no output                                     |
| `npm run lint`               | PASS   | backend clean; frontend "All files pass linting."                   |
| `npm run test`               | PASS   | backend 53 tests / 6 files; frontend 170 tests / 20 files           |
| `npm run build`              | PASS   | backend tsc; frontend bundle 260.36 kB initial, lazy chunks emitted |
| `npm run test:db -w backend` | PASS   | 6 files, 143 tests; no pending migrations                           |
| QA API checks                | PASS   | QA-001–QA-014 recorded in `docs/qa/M10-openapi-and-reviews.md`      |

#### Review

| Category | Result | Evidence                                                           |
| -------- | ------ | ------------------------------------------------------------------ |
| Accuracy | PASS   | Commands and recorded output match the running development API     |
| Honesty  | PASS   | Browser and assistive-technology cases are `NOT RUN`, with reasons |
| Links    | PASS   | README and all three indexes link the new documents                |
| Secrets  | PASS   | QA examples use seed accounts; the observed cookie is redacted     |

#### SKIPs and concerns

- QA-016 to QA-022 are `NOT RUN`: no browser, screen reader, zoom or second origin in this pass.
- No automated axe/Lighthouse scan; adding browser automation is an M11 decision.

## Validation history

| Date       | Phase | Step                         | Result | Notes                                      |
| ---------- | ----- | ---------------------------- | ------ | ------------------------------------------ |
| 2026-12-11 | —     | —                            | —      | M10 started                                |
| 2026-12-11 | 1     | Backend typecheck            | PASS   | OpenAPI scaffolding compiles               |
| 2026-12-11 | 1     | `openapi.test.ts`            | PASS   | 15 tests, 23 operations                    |
| 2026-12-11 | 2     | Full suite + build           | PASS   | Backend 47, frontend 169, production build |
| 2026-12-11 | 3     | Targeted security tests      | PASS   | 35 tests across env, app and openapi       |
| 2026-12-11 | 4     | Frontend suite               | PASS   | 20 files, 170 tests                        |
| 2026-12-11 | 5     | `npm run format:check`       | PASS   | Prettier clean                             |
| 2026-12-11 | 5     | `npm run typecheck`          | PASS   | Both workspaces                            |
| 2026-12-11 | 5     | `npm run lint`               | PASS   | Both workspaces                            |
| 2026-12-11 | 5     | `npm run test`               | PASS   | Backend 53, frontend 170                   |
| 2026-12-11 | 5     | `npm run build`              | PASS   | Both workspaces                            |
| 2026-12-11 | 5     | `npm run test:db -w backend` | PASS   | 6 files, 143 tests                         |
| 2026-12-11 | 5     | QA API checks                | PASS   | QA-001–QA-014; browser cases NOT RUN       |
