# Deployment runbook

This describes the production-like topology in `compose.prod.yaml`: PostgreSQL, a one-shot migration
job, the API and nginx. It is a single-host, single-API, same-origin deployment. It is **not** a cloud
guide and it does not include TLS certificates, DNS, managed PostgreSQL, multiple API instances or
Kubernetes.

For the reasoning behind the shape, read [ADR 0010](decisions/0010-production-topology-and-migrations.md).

## Topology

```text
browser
  │  https (terminated at the edge in a real deployment)
  ▼
web (nginx)  ── /api/* ──▶  api (Node/Express)
  │                            │
  └── Angular static files     ▼
                            db (PostgreSQL)

migrate (one-shot) ──▶ db        # runs before api starts
```

- Only `web` publishes a host port. `api` and `db` are reachable only on the Compose network.
- The browser sees one origin, so the session cookie's `SameSite=Lax` assumption from
  [ADR 0007](decisions/0007-sessions.md) still holds.
- The API image does not contain the Prisma CLI. The `migrate` service uses a separate image stage.

## Prerequisites

- Docker Engine 24+ with Compose v2/v5.
- A host with enough memory for PostgreSQL plus two small Node/nginx containers (2 GB is comfortable).
- A TLS terminator in front of `web` for any real use. The stack itself serves HTTP on port 8080.

## Configure

```powershell
Copy-Item .env.production.example .env.production
```

Replace every value in `.env.production`:

| Variable              | Meaning                                                                |
| --------------------- | ---------------------------------------------------------------------- |
| `WEB_PORT`            | Host port for nginx. Default `8080`.                                   |
| `APP_ORIGIN`          | Exact public https origin, for example `https://worknest.example`.     |
| `LOG_LEVEL`           | `debug`, `info`, `warn` or `error`.                                    |
| `SESSION_COOKIE_NAME` | Cookie name. Default `wn_session`.                                     |
| `SESSION_TTL_DAYS`    | Absolute session lifetime, 1–365.                                      |
| `POSTGRES_USER`       | Database role.                                                         |
| `POSTGRES_PASSWORD`   | Long random password. URL-reserved characters must be percent-encoded. |
| `POSTGRES_DB`         | Database name.                                                         |

`.env.production` is ignored by Git. Only `.env.production.example` is tracked.

`APP_ORIGIN` must be **https**; the API refuses to start in production with an http origin. The API
also refuses to start with the development database URL, so a missing configuration fails loudly
instead of serving traffic against the wrong database.

## Build and start

```powershell
docker compose --env-file .env.production -f compose.prod.yaml build
docker compose --env-file .env.production -f compose.prod.yaml up -d
```

Startup order is enforced by health and completion conditions:

1. `db` becomes healthy.
2. `migrate` runs `prisma migrate deploy` and exits 0.
3. `api` starts and becomes healthy.
4. `web` starts.

Check it:

```powershell
docker compose --env-file .env.production -f compose.prod.yaml ps
```

`migrate` should show `Exited (0)`. The other three should be `healthy`.

## Verify

```powershell
# The Angular shell and the SPA fallback
curl.exe -i http://localhost:8080/
curl.exe -i http://localhost:8080/login

# The API through the same origin
curl.exe -i http://localhost:8080/api/health
curl.exe -i http://localhost:8080/api/openapi.json

# Swagger UI must not exist in production
curl.exe -o NUL -w "%{http_code}`n" http://localhost:8080/api/docs   # 404
```

Expected:

- `/` and a client-side route both return the Angular `index.html` with `Cache-Control: no-cache`.
- Hashed assets carry `Cache-Control: public, max-age=31536000, immutable`.
- `/api/health` returns `200` and `Cache-Control: no-store`.
- `/api/docs` returns `404`.

### TLS and the local HTTP limitation

Production cookies are `Secure`. A browser will not store them over plain `http://localhost`, so a
full sign-in cannot be verified against the local HTTP stack. Routing, headers, migrations and health
can be. For a real sign-in test, put the stack behind a TLS terminator (or a local certificate the
browser trusts) and set `APP_ORIGIN` to that https origin.

Do not "fix" this by turning off `Secure` in production. That would send the session cookie over
plaintext.

## Logs

```powershell
docker compose --env-file .env.production -f compose.prod.yaml logs -f api
docker compose --env-file .env.production -f compose.prod.yaml logs -f web
```

The API writes one JSON object per line. After M11's logging phase, every request line carries
`requestId`, and the same value is returned in the `X-Request-Id` response header. See
[observability.md](observability.md).

## Migrations

- `prisma/migrations` is the only source of schema changes; never edit an applied migration.
- `migrate` is idempotent: when there is nothing to apply it exits 0 with "No pending migrations".
- Migrations are forward-only here. A failed migration stops `api` from starting because Compose
  requires `migrate` to complete successfully.
- Take a database backup before applying a migration in a real environment.

## Update and roll back

```powershell
# After pulling a reviewed change
docker compose --env-file .env.production -f compose.prod.yaml build
docker compose --env-file .env.production -f compose.prod.yaml up -d
```

Rolling back application code means checking out the previous commit and rebuilding. Rolling back a
migration is a data decision, not a command: restore the database backup or write a new forward
migration. This project does not use `prisma migrate reset` outside local development.

## Data and backups

The database lives in the named volume `worknest_prod_pgdata`. A simple logical backup:

```powershell
docker compose --env-file .env.production -f compose.prod.yaml exec -T db `
  pg_dump -U worknest worknest > worknest-backup.sql
```

Treat that file as sensitive: it contains password hashes, sessions and workspace data.

## Runtime image audit

The runtime image must not contain the Prisma CLI chain:

```powershell
docker run --rm worknest-api:check node -e "const fs=require('node:fs'); for (const p of ['prisma','@prisma/config','effect']) { if (fs.existsSync('/app/node_modules/'+p)) { console.error('present: '+p); process.exit(1); } } console.log('runtime dependency audit OK')"
```

See [the M11 security review](reviews/security-M11.md) for the full result.

## Known limitations

- One API instance. The sign-in rate limiter is in memory and per process; a shared store is
  deferred until multiple instances exist.
- No global API rate limit; only sign-in is limited.
- No session pruning; expired rows are ignored, not swept.
- No TLS in this repository. The edge must terminate it.
- No monitoring, log shipping or alerting. Logs go to the container runtime; collect them there.
- The `web` container runs nginx as its default user. A fully unprivileged nginx image or a
  read-only root filesystem is a later hardening step.
