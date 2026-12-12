# Progress: SPEC-007

**Status legend:** `pending` · `in_progress` · `impl_done` · `validated` · `reviewed` ·
`awaiting_approval` · `approved` · `blocked`

**Cycle:** one implement → validate → review pass that ends in FAIL. Reset to `0/3` on approval and
on user-directed re-implementation. Three failed cycles → `blocked`.

## Summary

| Phase | Status      | Cycles | Last agent   | Notes                                                    |
| ----- | ----------- | ------ | ------------ | -------------------------------------------------------- |
| 1     | validated   | 0/3    | orchestrator | Topology, images, migrations and trusted-proxy config    |
| 2     | validated   | 0/3    | orchestrator | Request ids, request logging and redaction               |
| 3     | in_progress | 0/3    | orchestrator | Performance dataset, load baseline and query plans       |
| 4     | pending     | 0/3    | —            | Image audit and remaining security follow-ups            |
| 5     | pending     | 0/3    | —            | ADRs, docs, learning note 13, QA guide, final validation |

Overall: **in_progress** (2026-12-11).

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

**Status:** pending
**Cycles:** 0/3
**Last updated:** 2026-12-11

#### Implementation

- Pending.

#### Validation

| Step | Result | Evidence |
| ---- | ------ | -------- |
|      |        |          |

#### Review

| Category                 | Result | Evidence |
| ------------------------ | ------ | -------- |
| Correctness              |        |          |
| Security & authorization |        |          |
| API contract             |        |          |
| Tests                    |        |          |
| Design system            |        |          |
| Cross-feature impact     |        |          |
| Maintainability          |        |          |
| Docs / ADR               |        |          |

#### SKIPs and concerns

- Pending.

### Phase 4: Image audit and security follow-ups

**Status:** pending
**Cycles:** 0/3
**Last updated:** 2026-12-11

#### Implementation

- Pending.

#### Validation

| Step | Result | Evidence |
| ---- | ------ | -------- |
|      |        |          |

#### Review

| Category                 | Result | Evidence |
| ------------------------ | ------ | -------- |
| Correctness              |        |          |
| Security & authorization |        |          |
| API contract             |        |          |
| Tests                    |        |          |
| Design system            |        |          |
| Cross-feature impact     |        |          |
| Maintainability          |        |          |
| Docs / ADR               |        |          |

#### SKIPs and concerns

- Pending.

### Phase 5: Docs and QA

**Status:** pending
**Cycles:** 0/3
**Last updated:** 2026-12-11

#### Implementation

- Pending.

#### Validation

| Step | Result | Evidence |
| ---- | ------ | -------- |
|      |        |          |

#### Review

| Category                 | Result | Evidence |
| ------------------------ | ------ | -------- |
| Correctness              |        |          |
| Security & authorization |        |          |
| API contract             |        |          |
| Tests                    |        |          |
| Design system            |        |          |
| Cross-feature impact     |        |          |
| Maintainability          |        |          |
| Docs / ADR               |        |          |

#### SKIPs and concerns

- Pending.

## Validation history

| Date       | Phase | Step                     | Result | Notes                                   |
| ---------- | ----- | ------------------------ | ------ | --------------------------------------- |
| 2026-12-11 | —     | —                        | —      | M11 started                             |
| 2026-12-12 | 1     | Backend targeted tests   | PASS   | 26 tests across env and app             |
| 2026-12-12 | 1     | `npm run typecheck`      | PASS   | Both workspaces                         |
| 2026-12-12 | 1     | `npm run lint`           | PASS   | Both workspaces                         |
| 2026-12-12 | 1     | `npm test`               | PASS   | Backend 59, frontend 170                |
| 2026-12-12 | 1     | `npm run build`          | PASS   | Backend tsc; frontend 260.36 kB         |
| 2026-12-12 | 1     | `npm run format:check`   | PASS   | Prettier clean                          |
| 2026-12-12 | 1     | Image builds             | PASS   | API and web images built                |
| 2026-12-12 | 1     | Full stack smoke         | PASS   | Healthy; migrations applied; docs 404   |
| 2026-12-12 | 2     | Targeted logging tests   | PASS   | 30 tests                                |
| 2026-12-12 | 2     | `npm test`               | PASS   | Backend 76, frontend 170                |
| 2026-12-12 | 2     | Manual request-id checks | PASS   | Generated on 200/404; client id ignored |
