# SPEC-007: Production topology, observability and performance baseline

**Status:** In progress (2026-12-11)
**Created:** 2026-12-11
**Owner:** orchestrator

## Problem

WorkNest has only ever run as two development processes: `ng serve` on port 4200 and the API on
port 3000, joined by the Angular dev proxy. That setup hides three production questions.

1. **There is no deployable topology.** Nothing builds container images, applies migrations as a
   separate step, serves the Angular build, or puts the app and API on one origin. Without one
   origin, the `SameSite=Lax` session cookie assumption in ADR 0007 is untested outside development.
2. **A request cannot be followed.** The logger writes structured lines, but nothing correlates the
   lines produced by one request. A 500 in a log has no id that a client, a proxy log or a second
   line can be matched against.
3. **Performance is assumed, not measured.** No dataset is large enough to show whether the keyset
   pagination, dashboard aggregation and current indexes hold up. There is no baseline, so any later
   claim of "faster" or "needs an index" is guesswork.

M11 also carries the deployment-related findings from the M10 security review: the Prisma CLI and
`effect` in the runtime dependency graph (F1), the missing trusted-proxy setting (F3), and the
deferred shared rate-limit store and session pruning (F4, F9).

## Scope

### In scope

- A multi-stage API image with `build`, `runtime` and `migrator` stages, and an Angular image served
  by nginx.
- `compose.prod.yaml` running PostgreSQL, a one-shot migration job, the API and the web server on one
  published port, with healthchecks and startup ordering.
- A same-origin nginx configuration: `/api` proxy, SPA fallback, gzip, static caching, security
  headers and a request-size limit.
- A validated `TRUST_PROXY` hop count so `req.ip` and the login limiter work behind nginx, and it can
  never be a bare `true`.
- Request ids generated per request, returned as `X-Request-Id`, attached to request logs and error
  logs, with recursive redaction of secret-looking metadata.
- A development-only performance dataset and a dependency-free load script. Recorded p50/p95/p99,
  requests per second and `EXPLAIN` plans for the measured endpoints.
- An explicit image audit that proves `prisma`, `@prisma/config` and `effect` are absent from the
  runtime image.
- ADRs 0010 and 0011, deployment/observability/performance docs, learning note 13 with exercises,
  an M11 QA guide, and updates to architecture and README.

### Out of scope

- A cloud provider, DNS, TLS certificates, a managed PostgreSQL service, or Kubernetes.
- Multi-instance scaling, a shared rate-limit store (Redis), background workers or queues.
- GitHub Actions or any hosted CI. The validation commands stay local and documented.
- Session pruning, a global API rate limiter, and application-level caching. These are deferred with
  explicit triggers.
- Changing the API response shape. The request id is a response header, not a new error field.
- Browser performance profiling (Lighthouse/Core Web Vitals) and browser automation.

## Iron rules

1. The runtime image must not contain the Prisma CLI, `@prisma/config` or `effect`. The migrator is a
   separate stage and is the only place the CLI runs.
2. No secret is copied into an image. `.dockerignore` excludes every `.env*` file except the example,
   and Compose reads values from the operator's environment.
3. The application stays same-origin. nginx proxies `/api`; the API is not published to the host in
   the production compose file.
4. `SameSite=Lax` and `Secure` remain correct: one origin, HTTPS at the edge in a real deployment.
5. `TRUST_PROXY` is a hop count between 1 and 10 or empty. `true` is rejected at startup.
6. Logs never contain cookies, authorization headers, request bodies, passwords, tokens, emails or
   query strings. Redaction is a safety net, not the only control.
7. A request id from a client is accepted only when `TRUST_PROXY` is configured and the value matches
   a bounded safe pattern; otherwise the server generates one.
8. No index is added without a recorded `EXPLAIN` plan that shows the current access path is a
   problem. No cache is added at all in this milestone.
9. Performance numbers are reported with the machine, dataset size, command and date. An unrun
   measurement is `NOT RUN`, never an estimate presented as evidence.
10. No new dependency. The load tool uses Node's built-in `fetch` and `node:perf_hooks`.

## Phases

| Phase | Goal                                                             | Files                                                                                                                                                                           | Status      |
| ----- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 1     | Production topology, images, migrations and trusted-proxy config | `backend/Dockerfile`, `frontend/Dockerfile`, `deploy/`, `compose.prod.yaml`, `.env.production.example`, `backend/src/config/env.ts`, `backend/src/app.ts`, `docs/deployment.md` | validated   |
| 2     | Request ids, request logging and redaction                       | `backend/src/lib/request-id.ts`, `backend/src/lib/logger.ts`, `backend/src/middleware/request-logger.ts`, `backend/src/app.ts`, tests                                           | validated   |
| 3     | Performance dataset, load baseline and measured query plans      | `backend/scripts/perf-seed.ts`, `backend/scripts/load-test.mjs`, `backend/package.json`, `docs/performance.md`                                                                  | validated   |
| 4     | Image audit and the remaining security follow-ups                | `docs/reviews/security-M11.md`, tests, `compose.prod.yaml` verification                                                                                                         | validated   |
| 5     | ADRs, architecture, learning note, QA guide and final validation | `docs/decisions/0010-*`, `docs/decisions/0011-*`, `docs/observability.md`, `docs/qa/M11-*`, `docs/learning/13-*`, `docs/architecture.md`, `README.md`                           | in_progress |

## Validation

Every command in the orchestration skill's "Validation commands" list, in that order. Add:

```text
docker compose --env-file .env.production.example -f compose.prod.yaml config
docker build --target runtime -f backend/Dockerfile -t worknest-api:check .
docker build -f frontend/Dockerfile -t worknest-web:check .
docker run --rm worknest-api:check node -e "require('node:fs').existsSync('/app/node_modules/prisma')"
npm run perf:seed -w backend   # development database only
npm run perf:load -w backend -- --duration 10 --concurrency 10
docker exec worknest-db psql -U worknest -d worknest -c "EXPLAIN (ANALYZE, BUFFERS) ..."
```

`docker compose up` and an image build are `NOT RUN` until they actually execute; network or Docker
unavailability is a recorded SKIP with the attempted command, never a PASS.

## Decisions and open questions

- **nginx in front of one API, not two published ports.** Cookies stay same-origin, `SameSite=Lax`
  remains sufficient, and the browser cannot reach the API past the proxy. The cost is one more
  process and a proxy config to keep honest.
- **A separate migrator stage instead of running migrations at API startup.** A one-shot job makes
  the migration result visible in `docker compose ps`, stops several API replicas from racing, and
  keeps the Prisma CLI out of the runtime image. The cost is one more image stage and an explicit
  ordering dependency.
- **Hop-count `TRUST_PROXY`, not a subnet list.** The topology has exactly one proxy hop and
  Express's hop count is easy to reason about. A subnet variant can be added when a load balancer
  adds a second hop; accepting arbitrary strings now would be a wider footgun.
- **Keep the JSON logger; add request correlation and redaction.** A dedicated logger (pino) buys
  transports and sampling, which are not needed with one process and no log shipper. The existing
  one-line JSON shape is already ingestible.
- **A built-in load script instead of `autocannon`.** It avoids a new dependency and makes the
  measurement logic visible: concurrency, duration, percentile calculation and cookie handling.
  It is a baseline tool, not a benchmark suite; its limitations are documented.
- **No index or cache unless the plan says so.** The dataset is deliberately large enough to make
  the access path visible. Any index change would be a separate reviewed migration, not a silent
  part of a performance note.
