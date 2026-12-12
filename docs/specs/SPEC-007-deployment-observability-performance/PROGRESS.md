# Progress: SPEC-007

**Status legend:** `pending` · `in_progress` · `impl_done` · `validated` · `reviewed` ·
`awaiting_approval` · `approved` · `blocked`

**Cycle:** one implement → validate → review pass that ends in FAIL. Reset to `0/3` on approval and
on user-directed re-implementation. Three failed cycles → `blocked`.

## Summary

| Phase | Status    | Cycles | Last agent   | Notes                                                    |
| ----- | --------- | ------ | ------------ | -------------------------------------------------------- |
| 1     | validated | 0/3    | orchestrator | Topology, images, migrations and trusted-proxy config    |
| 2     | validated | 0/3    | orchestrator | Request ids, request logging and redaction               |
| 3     | validated | 0/3    | orchestrator | Performance dataset, load baseline and query plans       |
| 4     | validated | 0/3    | orchestrator | Image audit and remaining security follow-ups            |
| 5     | validated | 0/3    | orchestrator | ADRs, docs, learning note 13, QA guide, final validation |

Overall: **validated** (2026-12-12).

## Phase details

### Phase 1: Production topology

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-12

#### Implementation

- Added `backend/Dockerfile` with `build`, `prod-deps`, `runtime` and `migrator` stages. The runtime
  copies a pruned `node_modules`; the migrator keeps the CLI.
- Added `frontend/Dockerfile` (Angular build → `nginx:1.29-alpine`) and `deploy/nginx.conf` with
  same-origin `/api` proxy, SPA fallback, gzip, immutable asset caching, `no-cache` HTML and a
  100 KB body limit.
- Added `deploy/security-headers.conf` after the first smoke run exposed duplicate, conflicting
  security headers on `/api` (nginx + Helmet). Static responses use the nginx set; API responses keep
  Helmet's.
- Added `compose.prod.yaml` (`db`, one-shot `migrate`, `api`, `web`), only `web` published.
- Added `.env.production.example`, `.dockerignore`, and a `.gitignore` exception so the production
  example is tracked while `.env.production` stays ignored.
- Added `TRUST_PROXY` to `loadEnv`: empty means `false`; only integer hops `1`–`10` are accepted.
  `true`, `0`, `11` and non-numeric values fail startup. `app.ts` applies it before any IP consumer.
- Added `docs/deployment.md` with configure/build/start/verify/logs/migration/backup/rollback and the
  local HTTP/TLS limitation.

#### Validation

| Step                        | Result | Evidence                                                                     |
| --------------------------- | ------ | ---------------------------------------------------------------------------- |
| Backend targeted tests      | PASS   | `env.test.ts` + `app.test.ts`, 26 tests                                      |
| `npm run typecheck`         | PASS   | backend and frontend, no output                                              |
| `npm run lint`              | PASS   | backend clean; frontend "All files pass linting."                            |
| `npm test`                  | PASS   | backend 59 tests / 6 files; frontend 170 tests / 20 files                    |
| `npm run build`             | PASS   | backend tsc; frontend initial 260.36 kB                                      |
| `npm run format:check`      | PASS   | all matched files use Prettier                                               |
| `docker compose ... config` | PASS   | resolved the production file with the example env                            |
| API runtime image build     | PASS   | `worknest-api:check` built from `backend/Dockerfile`                         |
| Web image build             | PASS   | `worknest-web:check` built from `frontend/Dockerfile`                        |
| Runtime dependency audit    | PASS   | `prisma`, `@prisma/config`, `effect`, `typescript` absent                    |
| API image start             | PASS   | `production` log line; `GET /api/health` 200                                 |
| Full stack start            | PASS   | `db`/`api`/`web` healthy; `migrate` exited 0                                 |
| Migrations applied          | PASS   | both committed migrations applied in the smoke database                      |
| Same-origin checks          | PASS   | `/` 200, `/workspaces/anything` 200 HTML, `/api/health` 200, `/api/docs` 404 |
| nginx caching/gzip/headers  | PASS   | assets immutable, HTML `no-cache`, gzip on, static security headers          |

Smoke stack used a throwaway Compose project (`worknest-smoke`), a local `.env.production`, and port
8090; it was removed with `down -v` and the local env file deleted.

#### Review

| Category                 | Result | Evidence                                                                     |
| ------------------------ | ------ | ---------------------------------------------------------------------------- |
| Correctness              | PASS   | Health, SPA fallback, docs gate and migrations verified in the running stack |
| Security & authorization | PASS   | API/DB unpublished, non-root API, secrets excluded by `.dockerignore`        |
| API contract             | PASS   | No route or DTO change; `/api` cache and Helmet headers preserved            |
| Tests                    | PASS   | Trusted-proxy parsing and app setting covered; no test weakened              |
| Design system            | N/A    | No UI component change                                                       |
| Cross-feature impact     | PASS   | Dev proxy unchanged; production proxying is additive                         |
| Maintainability          | PASS   | One Dockerfile per app, commented stages, one nginx server block             |
| Docs / ADR               | PASS   | `docs/deployment.md`; ADR 0010 follows in Phase 5                            |

#### SKIPs and concerns

- Sign-in through the smoke stack was not run: production cookies are `Secure` and the local stack is
  HTTP. Routing, migrations and health were verified; a real sign-in needs TLS at the edge.
- The nginx container uses the image's default user. An unprivileged image or read-only root
  filesystem is deferred, not claimed.
- `migrate` re-runs on every `up`; it is idempotent and exits 0 with "No pending migrations".

### Phase 2: Request logging

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-12

#### Implementation

- Added `lib/request-id.ts`: UUID generation, a bounded `[A-Za-z0-9._-]{8,128}` pattern, and a
  resolver that ignores client ids unless `TRUST_PROXY` is configured.
- Added `middleware/request-logger.ts`: sets `X-Request-Id` before routing, times the request with
  `process.hrtime.bigint()`, and logs `request.completed` on `finish` with method, query-free path,
  status, duration, address and `userId` when authenticated.
- `/api/health` still gets an id but is not logged, so Docker healthchecks do not dominate the log.
- Added recursive, non-mutating redaction to `lib/logger.ts` for keys containing `password`, `token`,
  `cookie`, `authorization`, `secret` or `email`, with a depth limit.
- The 500 log now carries the same `requestId` and `userId`, and logs a query-free path.
- Wired the middleware before Helmet and the routes in `app.ts`; added `requestId` to the Express
  request type.
- Added `request-id.test.ts`, `request-logger.test.ts`, redaction tests in `logger.test.ts`, and
  integration header/spoofing tests in `app.test.ts`.

#### Validation

| Step                    | Result | Evidence                                                         |
| ----------------------- | ------ | ---------------------------------------------------------------- |
| Backend typecheck       | PASS   | `npm run typecheck -w backend`                                   |
| Targeted tests          | PASS   | 4 files, 30 tests                                                |
| `npm run typecheck`     | PASS   | Both workspaces                                                  |
| `npm run lint`          | PASS   | Both workspaces; one unnecessary assertion fixed                 |
| `npm test`              | PASS   | backend 76 tests / 8 files; frontend 170 tests / 20 files        |
| `npm run build`         | PASS   | backend tsc; frontend 260.36 kB                                  |
| `npm run format:check`  | PASS   | Prettier clean                                                   |
| Manual dev header check | PASS   | `/api/health` and a 404 both returned a generated `X-Request-Id` |
| Manual client-id check  | PASS   | `client-request-1234` was ignored without `TRUST_PROXY`          |

#### Review

| Category                 | Result | Evidence                                                                 |
| ------------------------ | ------ | ------------------------------------------------------------------------ |
| Correctness              | PASS   | Header set before routing; finish log runs after `req.user` is attached  |
| Security & authorization | PASS   | Client ids gated by proxy trust; query/body/cookie/email never logged    |
| API contract             | PASS   | Header only; no response body or OpenAPI change                          |
| Tests                    | PASS   | Generation, trust, spoofing, redaction, health skip, user id, 404 header |
| Design system            | N/A    | No UI change                                                             |
| Cross-feature impact     | PASS   | Existing logs unchanged except redaction; healthcheck noise suppressed   |
| Maintainability          | PASS   | Pure id helper, one middleware, small logger change                      |
| Docs / ADR               | PASS   | `docs/observability.md` and ADR 0011 follow in Phase 5                   |

#### SKIPs and concerns

- An aborted request never emits `finish`, so it produces no completion line. Recording an abort path
  would need a `close` handler and a separate event; deferred rather than guessed.
- Log shipping, sampling and pino are not added. Triggers are recorded in `docs/observability.md`.
- Request logs still go to the container runtime; no file rotation is configured.

### Phase 3: Performance baseline

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-12

#### Implementation

- Added `backend/scripts/perf-seed.ts`: development-only, deterministic dataset that owns one
  workspace (`perf-lab`), resets only that workspace's projects and tasks, and refuses
  `NODE_ENV=production` before environment validation so the refusal message is unambiguous.
- Dataset: 3 members, 10 active + 1 archived project, 1,020 live tasks and 44 soft-deleted tasks with
  mixed status, priority, assignee and due date. Verified idempotent by running the seed twice.
- Added `backend/scripts/load-test.mjs`: signs in once, discovers the workspace and an active project
  through the API, then runs closed-loop workers over `auth/me`, dashboard, projects and tasks.
  Reports per endpoint requests, errors, req/s, min, p50, p95, p99, max and status counts; exits
  non-zero on any failure. Uses only Node built-ins.
- Added `perf:seed` and `perf:load` scripts; included `scripts/**/*.ts` in the backend typecheck and
  scoped the type-aware ESLint config to TypeScript so the plain-JS load script lints without a
  project binding.
- Added `docs/performance.md` with dataset, environment, command, recorded output, trimmed plans and
  the index decision.
- No index or dependency was added.

#### Validation

| Step                         | Result | Evidence                                                                                        |
| ---------------------------- | ------ | ----------------------------------------------------------------------------------------------- |
| Seed refused in production   | PASS   | `NODE_ENV=production` exited 1 with the explicit refusal message                                |
| Seed idempotent              | PASS   | Two runs both reported 11 projects / 1,020 live tasks; SQL confirmed 44 deleted rows, 3 members |
| `npm run perf:load`          | PASS   | 2,263 requests, 0 errors, 224.07 req/s, p50 36.29 ms, p95 96.66 ms                              |
| Per-endpoint report          | PASS   | All four endpoints present with req/s, min/p50/p95/p99/max, statuses                            |
| `EXPLAIN (ANALYZE, BUFFERS)` | PASS   | Task list 0.12 ms; project list 0.08 ms; dashboard counts 0.06–0.85 ms; recent tasks 0.20 ms    |
| Backend typecheck / lint     | PASS   | `npm run typecheck -w backend`, `npm run lint -w backend`                                       |

Full recorded output and plans are in `docs/performance.md`.

#### Review

| Category                 | Result | Evidence                                                                        |
| ------------------------ | ------ | ------------------------------------------------------------------------------- |
| Correctness              | PASS   | Seed resets only its workspace; load test fails on any non-2xx or network error |
| Security & authorization | PASS   | Load test reuses the real session cookie; no bypass or seeded secret leak       |
| API contract             | PASS   | No application route, DTO or query behavior changed                             |
| Tests                    | PASS   | Existing suite untouched; script behavior verified by running it                |
| Design system            | N/A    | No UI change                                                                    |
| Cross-feature impact     | PASS   | New scripts and docs only; no service or schema change                          |
| Maintainability          | PASS   | Two small scripts, flags and defaults documented; no measurement dependency     |
| Docs / ADR               | PASS   | `docs/performance.md` records method, output and limits                         |

#### SKIPs and concerns

- The baseline ran in development mode against a Dockerized database. The compiled production image
  and the deployment host were not measured; that is recorded as a limit, not extrapolated.
- A search (`q`) baseline was not measured; the phase explicitly excluded `ILIKE` search.
- Percentiles are nearest-rank over one run; no repeated-run variance analysis was performed.

### Phase 4: Image audit and security follow-ups

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-12

#### Implementation

- Rebuilt `worknest-api:check` from the Phase 4 commit and audited the filesystem: `prisma`,
  `@prisma/config`, `effect` and `typescript` absent; `@prisma/client` and `swagger-ui-express`
  present.
- Started the rebuilt image in production mode: `/api/health` 200, `/api/docs` 404 and
  `/api/openapi.json` 200.
- Added proxy-address tests to `backend/src/app.test.ts`: forwarded header ignored without trust,
  last entry used with one trusted hop, and a rotating spoofed header unable to escape the sign-in
  limiter (five 401s then 429). The unrelated suite is now 19 tests in that file.
- Wrote `docs/reviews/security-M11.md` with the exact audit commands/output, the proxy mechanism and
  hop-count caveat, the dependency audit, and every deferred control with a trigger.
- Updated `docs/reviews/security-M10.md`: F1 and F3 are fixed, F4/F8/F9/F10 carry triggers, and every
  finding has an explicit status.
- Reran `npm audit --omit=dev` and recorded it. No `npm audit fix --force` and no Prisma downgrade.

#### Validation

| Step                     | Result   | Evidence                                                     |
| ------------------------ | -------- | ------------------------------------------------------------ |
| Runtime image rebuild    | PASS     | `worknest-api:check` built from current source               |
| Runtime dependency audit | PASS     | 6/6 expectations met; 152 top-level packages                 |
| Production image start   | PASS     | health 200, docs 404, openapi 200                            |
| Proxy tests              | PASS     | `src/app.test.ts`, 19 tests                                  |
| Backend typecheck / lint | PASS     | `npm run typecheck -w backend`, `npm run lint -w backend`    |
| `npm audit --omit=dev`   | RECORDED | 3 high vulnerabilities in the build-only Prisma/effect chain |

#### Review

| Category                 | Result | Evidence                                                                           |
| ------------------------ | ------ | ---------------------------------------------------------------------------------- |
| Correctness              | PASS   | Tests assert resolved `req.ip` and the limiter outcome, not implementation details |
| Security & authorization | PASS   | Spoofing path closed; runtime image lacks the vulnerable CLI chain                 |
| API contract             | PASS   | No route, DTO or response shape changed                                            |
| Tests                    | PASS   | 19 app tests; no test weakened                                                     |
| Design system            | N/A    | No UI change                                                                       |
| Cross-feature impact     | PASS   | Logging and rate limiting continue to key on the same `req.ip`                     |
| Maintainability          | PASS   | One review document; findings mapped to evidence and triggers                      |
| Docs / ADR               | PASS   | M10 statuses updated; M11 review linked from deployment docs                       |

#### SKIPs and concerns

- The audit is a filesystem check, not a runtime exploit test. The Prisma CLI is absent from the
  runtime image; the attack path is removed, not "patched".
- A TLS terminator in front of nginx changes the correct hop count. The review states this rather than
  pretending `1` is universal.
- No multi-instance rate-limit behavior was exercised; F4 remains accepted with a trigger.

### Phase 5: Docs and QA

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-12

#### Implementation

- Added ADR 0010 (one-origin topology and one-shot migrations) and ADR 0011 (request correlation and
  one-line logging), both with alternatives and consequences.
- Added `docs/observability.md`: log sources, the request line and its fields, the correlation flow,
  handling a user report, what is never logged, answerable/unanswerable incidents, and adoption
  triggers.
- Added learning note 13 and its exercises: same-origin cookies, build versus runtime dependencies,
  request ids as join keys, why a baseline needs a fixed dataset, and where the design would change.
- Added `docs/qa/M11-deployment-observability.md` from the QA template. Cases M11-001 … M11-019 are
  PASS with commands; M11-020 … M11-023 are `NOT RUN` with a named reason.
- Updated `docs/architecture.md` (status, deployment topology, observability, boundaries, project
  structure, open decisions), `README.md` (summary, scripts, deployment quick start, docs links,
  roadmap), ADR 0007 (M11 proxy update), and the ADR/learning/QA indexes.
- Completed Phase 5 status, acceptance criteria, every phase file and checklist, and the validation
  history.

#### Validation

| Step                                 | Result | Evidence                                                            |
| ------------------------------------ | ------ | ------------------------------------------------------------------- |
| `npm run format` then `format:check` | PASS   | Prettier reformatted five new docs; `format:check` clean afterwards |
| `npm run typecheck`                  | PASS   | Backend and frontend                                                |
| `npm run lint`                       | PASS   | Backend ESLint and frontend `ng lint`                               |
| `npm test`                           | PASS   | Backend 79 tests / 8 files; frontend 170 tests / 20 files           |
| `npm run build`                      | PASS   | Backend `tsc`; frontend initial 260.36 kB (71.11 kB transfer)       |
| `npm run test:db -w backend`         | PASS   | 143 tests / 6 files; no pending migrations                          |
| `docker compose … config --quiet`    | PASS   | Exit 0 with `.env.production.example`                               |
| `docker build` API runtime target    | PASS   | `worknest-api:check` present                                        |
| `docker build` web image             | PASS   | `worknest-web:check` built and present                              |
| Relative-link check                  | PASS   | 133 links across the new/changed docs; 0 missing                    |

#### Review

| Category                 | Result | Evidence                                                                       |
| ------------------------ | ------ | ------------------------------------------------------------------------------ |
| Correctness              | PASS   | Every recorded result maps to a command actually run in this session           |
| Security & authorization | PASS   | Docs state what is never logged; no secret or credential appears               |
| API contract             | PASS   | No schemas, routes or DTOs changed; OpenAPI behavior unchanged                 |
| Tests                    | PASS   | Full suite and DB suite pass; no test added or weakened for docs               |
| Design system            | N/A    | No UI or token change                                                          |
| Cross-feature impact     | PASS   | Docs-only; indexes and ADR 0007 link the new decisions                         |
| Maintainability          | PASS   | Every deferred control has a trigger; skipped QA cases are labelled            |
| Docs / ADR               | PASS   | ADR 0010/0011, deployment, observability, performance, learning and QA indexed |

#### SKIPs and concerns

- Browser sign-in on the local HTTP stack, a TLS deployment, multi-instance rate limiting and a manual
  accessibility pass are `NOT RUN` in the QA guide, each with its reason. They are not claimed as
  passing.
- The performance baseline was measured in development mode on one machine; it is a comparison ruler,
  not a production capacity figure.
- The link check covers relative links in the new and changed documents, not every file in the
  repository.
- M11-020 … M11-023 remain open manual cases; a future tester needs HTTPS or a second API instance to
  close them.

## Validation history

| Date       | Phase | Step                     | Result   | Notes                                                |
| ---------- | ----- | ------------------------ | -------- | ---------------------------------------------------- |
| 2026-12-11 | —     | —                        | —        | M11 started                                          |
| 2026-12-12 | 1     | Backend targeted tests   | PASS     | 26 tests across env and app                          |
| 2026-12-12 | 1     | `npm run typecheck`      | PASS     | Both workspaces                                      |
| 2026-12-12 | 1     | `npm run lint`           | PASS     | Both workspaces                                      |
| 2026-12-12 | 1     | `npm test`               | PASS     | Backend 59, frontend 170                             |
| 2026-12-12 | 1     | `npm run build`          | PASS     | Backend tsc; frontend 260.36 kB                      |
| 2026-12-12 | 1     | `npm run format:check`   | PASS     | Prettier clean                                       |
| 2026-12-12 | 1     | Image builds             | PASS     | API and web images built                             |
| 2026-12-12 | 1     | Full stack smoke         | PASS     | Healthy; migrations applied; docs 404                |
| 2026-12-12 | 2     | Targeted logging tests   | PASS     | 30 tests                                             |
| 2026-12-12 | 2     | `npm test`               | PASS     | Backend 76, frontend 170                             |
| 2026-12-12 | 2     | Manual request-id checks | PASS     | Generated on 200/404; client id ignored              |
| 2026-12-12 | 3     | Seed production refusal  | PASS     | `NODE_ENV=production` exited 1 with refusal message  |
| 2026-12-12 | 3     | Seed idempotency         | PASS     | Two runs: 11 projects, 1,020 live, 44 deleted tasks  |
| 2026-12-12 | 3     | Load baseline            | PASS     | 2,263 requests, 0 errors, 224.07 req/s, p95 96.66 ms |
| 2026-12-12 | 3     | Query plans              | PASS     | All measured plans 0.06–0.85 ms; no index added      |
| 2026-12-12 | 4     | Runtime image audit      | PASS     | 6/6 expectations; CLI chain absent                   |
| 2026-12-12 | 4     | Production image start   | PASS     | health 200, docs 404, openapi 200                    |
| 2026-12-12 | 4     | Proxy spoofing tests     | PASS     | 19 app tests including rotating-XFF limiter case     |
| 2026-12-12 | 4     | `npm audit --omit=dev`   | RECORDED | 3 high, build-only Prisma/effect chain               |
| 2026-12-12 | 5     | `npm run test:db`        | PASS     | 143 tests / 6 files; no pending migrations           |
| 2026-12-12 | 5     | Compose config           | PASS     | Exit 0 with `.env.production.example`                |
| 2026-12-12 | 5     | Image builds             | PASS     | API runtime and web images rebuilt and present       |
| 2026-12-12 | 5     | `npm run format:check`   | PASS     | Prettier clean after `npm run format`                |
| 2026-12-12 | 5     | `npm run typecheck`      | PASS     | Both workspaces                                      |
| 2026-12-12 | 5     | `npm run lint`           | PASS     | Backend and frontend                                 |
| 2026-12-12 | 5     | `npm test`               | PASS     | Backend 79, frontend 170                             |
| 2026-12-12 | 5     | `npm run build`          | PASS     | Backend tsc; frontend 260.36 kB initial              |
| 2026-12-12 | 5     | Relative-link check      | PASS     | 133 links checked, 0 missing                         |
