# QA: M11 — Deployment, observability and performance

**Milestone:** M11
**Status:** passed with gaps
**Related spec:** `docs/specs/SPEC-007-deployment-observability-performance/`
**Last updated:** 2026-12-12

## Scope

This guide covers the production-like Compose stack, the API/web images, request correlation and
logging, the performance dataset and load baseline, and the M11 security follow-ups.

It deliberately leaves browser sign-in on the local HTTP stack, TLS deployment behavior and
multi-instance rate limiting as `NOT RUN`: each needs a certificate or a second instance that this
repository does not provide. Automated coverage for proxy trust lives in `backend/src/app.test.ts`.

## Prerequisites

- Docker Desktop with Compose v2/v5.
- Node `24.15.0`, npm `>=11`.
- The development database from `docker compose up -d`.
- Ports `3000` (dev API), `8090` (this guide's prod-like web) free.

## Setup

### A. Development checks

```powershell
npm install
docker compose up -d --wait
Copy-Item .env.example backend/.env
npm run dev:backend   # keep this terminal open for the request-id cases
```

### B. Production-like stack

Create a throwaway env file. Do not reuse a real secret.

```powershell
@'
WEB_PORT=8090
APP_ORIGIN=https://localhost:8090
LOG_LEVEL=info
SESSION_COOKIE_NAME=wn_session
SESSION_TTL_DAYS=7
POSTGRES_USER=worknest
POSTGRES_PASSWORD=worknest_prod_smoke_only
POSTGRES_DB=worknest
'@ | Set-Content .env.production

docker compose --env-file .env.production -p worknest-m11qa -f compose.prod.yaml up -d --build
```

`.env.production` is ignored by Git. Builds may report a non-zero exit code from Docker Desktop while
still producing the image; verify with `docker images` before treating it as a failure.

## Test data

| Account or value                                      | How it is created              | Use                       |
| ----------------------------------------------------- | ------------------------------ | ------------------------- |
| `perf-owner@worknest.local` / `worknest-perf-owner`   | `npm run perf:seed -w backend` | Load baseline sign-in     |
| `perf-member@worknest.local` / `worknest-perf-idle`   | same seed                      | Idle member               |
| `perf-teammate@worknest.local` / `worknest-perf-idle` | same seed                      | Idle member               |
| `perf-lab` workspace                                  | same seed                      | Fixed performance dataset |

## Cases

| ID      | Area             | Steps                                                                                   | Expected result                                                  | Result  |
| ------- | ---------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------- |
| M11-001 | Compose config   | `docker compose --env-file .env.production.example -f compose.prod.yaml config --quiet` | Exit 0, no unresolved variable                                   | PASS    |
| M11-002 | API image        | `docker build --target runtime -f backend/Dockerfile -t worknest-api:check .`           | Build completes; image exists                                    | PASS    |
| M11-003 | Web image        | `docker build -f frontend/Dockerfile -t worknest-web:check .`                           | Build completes; image exists                                    | PASS    |
| M11-004 | Startup order    | `docker compose ... up -d`, then `ps`                                                   | `db`/`api`/`web` healthy; `migrate` exits 0                      | PASS    |
| M11-005 | SPA              | `curl.exe -i http://localhost:8090/` and `/workspaces/anything`                         | Both return the Angular shell, `Cache-Control: no-cache`         | PASS    |
| M11-006 | API proxy        | `curl.exe -i http://localhost:8090/api/health`                                          | `200`, JSON health body                                          | PASS    |
| M11-007 | Docs gate        | `curl` `/api/docs` and `/api/openapi.json`                                              | `404` and `200` respectively                                     | PASS    |
| M11-008 | Asset caching    | Request a hashed JS asset                                                               | `Cache-Control: public, max-age=31536000, immutable`             | PASS    |
| M11-009 | Compression      | Request `/` with `Accept-Encoding: gzip`                                                | `Content-Encoding: gzip` or `Vary: Accept-Encoding`              | PASS    |
| M11-010 | Header scoping   | Compare response headers for `/` and `/api/health`                                      | One CSP/XFO per response; static gets nginx's, API gets Helmet's | PASS    |
| M11-011 | Request id       | Dev API `GET /api/health` and a `404`                                                   | Both return a generated `X-Request-Id`                           | PASS    |
| M11-012 | Client id        | Dev API with `X-Request-Id: client-request-1234`                                        | Header is ignored; a different id is returned                    | PASS    |
| M11-013 | Proxy spoofing   | `npx vitest run src/app.test.ts`                                                        | 19 tests pass, including rotating-XFF limiter case               | PASS    |
| M11-014 | Seed safety      | `NODE_ENV=production npm run perf:seed -w backend`                                      | Exit 1 with the explicit refusal message                         | PASS    |
| M11-015 | Seed repeat      | Run `perf:seed` twice                                                                   | Both runs report 11 projects / 1,020 live tasks                  | PASS    |
| M11-016 | Load baseline    | `npm run perf:load -w backend -- --duration 10 --concurrency 10`                        | 2,263 requests, 0 errors, 224.07 req/s, p95 96.66 ms             | PASS    |
| M11-017 | Query plans      | Run the `EXPLAIN` statements from `docs/performance.md`                                 | Task list 0.12 ms; dashboard counts 0.06–0.85 ms                 | PASS    |
| M11-018 | Dependency audit | `npm audit --omit=dev`                                                                  | 3 high in the build-only Prisma/effect chain, recorded not fixed | PASS    |
| M11-019 | Runtime audit    | Filesystem check inside `worknest-api:check`                                            | CLI chain absent; `@prisma/client` present                       | PASS    |
| M11-020 | Browser sign-in  | Open `http://localhost:8090`, sign in                                                   | Session stored and workspace visible                             | NOT RUN |
| M11-021 | TLS deployment   | Repeat sign-in on an HTTPS host with a trusted certificate                              | `Secure` cookie accepted over HTTPS                              | NOT RUN |
| M11-022 | Multi-instance   | Run two API replicas and attempt coordinated sign-ins                                   | Shared limit, not 2× the limit                                   | NOT RUN |
| M11-023 | Accessibility    | Keyboard-only pass over unchanged UI                                                    | No regression                                                    | NOT RUN |

## API checks

These are the commands behind the cases above. Run them against the stack on `http://localhost:8090`.

```powershell
# SPA and fallback
curl.exe -s -D - http://localhost:8090/ -o NUL
curl.exe -s -o NUL -w "%{http_code} %{content_type}`n" http://localhost:8090/workspaces/does-not-exist

# API and docs
curl.exe -s -i http://localhost:8090/api/health
curl.exe -s -o NUL -w "docs=%{http_code}`n" http://localhost:8090/api/docs
curl.exe -s -o NUL -w "openapi=%{http_code}`n" http://localhost:8090/api/openapi.json

# Headers
curl.exe -s -D - http://localhost:8090/ -o NUL
curl.exe -s -D - http://localhost:8090/api/health -o NUL

# Gzip
curl.exe -s -D - -o NUL -H "Accept-Encoding: gzip" http://localhost:8090/
```

```powershell
# Runtime image audit
docker run --rm worknest-api:check node -e "const fs=require('node:fs'); const checks=[['prisma','absent'],['@prisma/config','absent'],['effect','absent'],['@prisma/client','present'],['swagger-ui-express','present'],['typescript','absent']]; let failed=false; for (const [p,expected] of checks) { const exists=fs.existsSync('/app/node_modules/'+p); const ok=(expected==='present')===exists; console.log((ok?'OK   ':'FAIL ')+p+': '+(exists?'present':'absent')); if(!ok) failed=true; } process.exit(failed?1:0)"

# Dependency audit (record the output; do not run `npm audit fix --force`)
npm audit --omit=dev
```

```powershell
# Performance dataset and baseline (development database only)
npm run perf:seed -w backend
npm run perf:load -w backend -- --duration 10 --concurrency 10
```

## Accessibility checks

No UI component changed in M11, so this guide does not re-run the M10 keyboard pass. M11-023 stays
`NOT RUN` rather than being claimed as a pass by association.

## Cleanup

```powershell
docker compose --env-file .env.production -p worknest-m11qa -f compose.prod.yaml down -v
Remove-Item .env.production
```

The `perf-lab` workspace and its tasks remain in the development database. Remove them only if you do
not need the dataset; reseeding resets its projects and tasks.

## Known gaps / SKIPs

- **SKIP M11-020:** browser sign-in was not run against the local stack. Production cookies are
  `Secure`, and the stack serves HTTP, so a browser will not store the session cookie. Routing,
  headers, migrations and health were verified instead.
- **SKIP M11-021:** no TLS certificate or host is configured in this repository. See
  `docs/deployment.md` for the edge-termination requirement.
- **SKIP M11-022:** the deployment runs one API instance. F4 in
  [the security review](../reviews/security-M11.md) records the shared-store trigger.
- **SKIP M11-023:** no browser or assistive technology was available in this environment.
- **SKIP manual proxy-header inspection:** the trusted-proxy behavior was proven by automated tests,
  not by sending a header through nginx and reading the log. The test asserts resolved `req.ip`.
- The load baseline ran in development mode on one machine. It is a ruler for comparison, not a
  production capacity claim.

## Evidence log

| Date       | Commit    | Tester       | Cases run                 | Result         | Notes                                                     |
| ---------- | --------- | ------------ | ------------------------- | -------------- | --------------------------------------------------------- |
| 2026-12-12 | `f3fc4b1` | orchestrator | M11-001 … M11-010         | PASS           | Images, Compose stack, migrations, routing, headers, gzip |
| 2026-12-12 | `ade09a8` | orchestrator | M11-011, M11-012          | PASS           | Request id on 200/404; client id ignored                  |
| 2026-12-12 | `b61dc17` | orchestrator | M11-014 … M11-017         | PASS           | Seed refusal/idempotency, load baseline, query plans      |
| 2026-12-12 | `b74cd7f` | orchestrator | M11-013, M11-018, M11-019 | PASS           | Proxy tests, dependency audit, runtime image audit        |
| 2026-12-12 | `b74cd7f` | orchestrator | M11-020 … M11-023         | NOT RUN / SKIP | See the SKIP list above                                   |
