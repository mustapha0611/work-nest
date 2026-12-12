# Phase 1: Production topology

**Status:** validated
**Depends on:** none

## Goal

After this phase the repository can build an API runtime image and an Angular web image, and
`compose.prod.yaml` can describe a complete same-origin stack: PostgreSQL, a one-shot migration job,
the API and nginx. `TRUST_PROXY` is a validated hop count, so the API knows the real client address
behind the proxy without ever trusting every hop.

## Files

### Create

- `backend/Dockerfile` — `build`, `runtime` and `migrator` stages.
- `frontend/Dockerfile` — Angular build plus nginx runtime.
- `deploy/nginx.conf` — proxy, SPA fallback, gzip, caching and headers.
- `compose.prod.yaml` — `db`, `migrate`, `api`, `web`.
- `.env.production.example` — placeholders only.
- `.dockerignore` — excludes secrets, node_modules, builds and git data.
- `docs/deployment.md` — prerequisites, configure, build, run, verify, roll back.

### Modify

- `backend/src/config/env.ts` — `TRUST_PROXY` parsed as `false | 1..10`.
- `backend/src/config/env.test.ts` — accept, reject `true`, reject 0/11.
- `backend/src/app.ts` — apply the trust-proxy setting before any IP consumer.
- `.gitignore` — keep `.env.production.example` tracked.
- `backend/package.json` — only if a build script is genuinely needed.

### Do not touch

- Prisma schema or migrations. Phase 1 applies existing migrations; it does not create them.
- Application routes, DTOs or the OpenAPI document.
- `compose.yaml` (the development database file) except if a comment is required.

## Requirements

- API runtime image runs as the non-root `node` user and starts `node dist/server.js` with no
  `.env` file present.
- The `runtime` stage must not contain `node_modules/prisma`, `node_modules/@prisma/config` or
  `node_modules/effect`. The `migrator` stage may.
- The API image installs production dependencies only; native `argon2` is built on the same base
  image that runs it.
- nginx serves the Angular browser build, falls back to `index.html` for client routes, proxies
  `/api` to `api:3000`, forwards `X-Forwarded-For`, `X-Forwarded-Proto`, `Host` and
  `X-Request-Id`, and limits request bodies to 100 KB.
- Only the web port is published. The API and database are reachable only on the Compose network.
- `migrate` waits for a healthy database and runs `prisma migrate deploy` once. `api` waits for
  `migrate` to complete successfully and for the database to be healthy.
- `TRUST_PROXY=true` fails startup. `TRUST_PROXY=1` sets Express's trust proxy to `1`.
- `.env.production.example` contains no real secret and is tracked by Git.

## Acceptance criteria

- [x] `docker compose --env-file .env.production.example -f compose.prod.yaml config` resolves.
- [x] Both images build.
- [x] The runtime image starts and serves `GET /api/health` when given a valid environment.
- [x] `node_modules/prisma`, `node_modules/@prisma/config` and `node_modules/effect` are absent from
      the runtime stage.
- [x] nginx serves the SPA, proxies `/api`, and the app and API share one origin.
- [x] `TRUST_PROXY` tests cover the accepted hop count and the rejected bare `true`.
- [x] `.env.production` is ignored; `.env.production.example` is tracked.

## Validation

```text
npm run typecheck
npm run test -w backend
docker compose --env-file .env.production.example -f compose.prod.yaml config
docker build --target runtime -f backend/Dockerfile -t worknest-api:check .
docker build -f frontend/Dockerfile -t worknest-web:check .
docker run --rm worknest-api:check node -e "const fs=require('node:fs'); for (const p of ['prisma','@prisma/config','effect']) { if (fs.existsSync('/app/node_modules/'+p)) { console.error('present: '+p); process.exit(1); } } console.log('runtime dependency audit OK')"
```

Then run the stack locally and check `/`, `/api/health`, an unknown SPA route, and the response
headers. Login over plain HTTP is expected to fail at the cookie step because production cookies are
`Secure`; record that as a limitation of the local smoke test, not a code failure.

## Notes for the implementer

- Match the existing dependency pin style: exact versions in `package.json`, exact base-image tags.
  The verified tag is `node:24.15.0-bookworm-slim`; nginx uses `nginx:1.29-alpine`.
- The repository is an npm workspace. Docker build contexts are the repository root because both
  images need `package-lock.json` and the workspace `package.json` files.
- `prisma generate` needs a syntactically valid `DATABASE_URL`, even though it does not connect.
  Supply a build-time dummy in the `RUN` step; never commit it.
- `prisma.config.ts` loads `backend/.env` when present. `.dockerignore` prevents it from being copied.
- Express's `trust proxy` accepts a number of hops. Set it before routes; the login limiter reads
  `req.ip`.
- nginx `add_header` is not inherited into a location that declares its own `add_header`. Prefer
  `expires` for static caching or repeat the headers deliberately.
