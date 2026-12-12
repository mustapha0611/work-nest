# ADR 0010: One-origin production topology and one-shot migrations

- Status: Accepted
- Date: 2026-12-12

## Context

M11 is the first deployment topology. Until now the only supported way to run WorkNest was the
development setup: the Angular dev server on `:4200` proxying `/api` to Node on `:3000`, with the
Prisma CLI available in the workspace.

A real deployment has to answer four questions at once:

1. **Origin.** The session cookie is `SameSite=Lax` and the API is assumed same-origin with the app
   ([ADR 0007](0007-sessions.md)). Serving the API from a separate origin would require CSRF tokens.
2. **Exposure.** The database and the Node process must not be directly reachable from the host if a
   reverse proxy can front them.
3. **Schema changes.** Applying migrations needs the Prisma CLI, but shipping the CLI in the process
   that serves traffic adds supply-chain surface and a vulnerable `effect` chain
   ([M11 review](../reviews/security-M11.md)).
4. **Operability on one host.** The deployment must be startable, inspectable and repeatable without a
   cloud provider, Kubernetes or a managed database.

## Decision

### Topology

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

- `compose.prod.yaml` defines four services: `db`, `migrate`, `api` and `web`.
- Only `web` publishes a host port. `api` and `db` are reachable only on the Compose network.
- nginx serves the Angular build and proxies `/api` unchanged to `api:3000`. The browser sees one
  origin, so the `SameSite=Lax` assumption still holds.
- TLS is expected from an edge terminator; this repository ships no certificate.

### Images

- `backend/Dockerfile` has four stages: `base`, `build`, `prod-deps`, `runtime`, plus a `migrator`
  target that keeps the Prisma CLI.
- `runtime` copies a pruned `node_modules` (`npm prune --omit=dev --omit=peer --omit=optional`). The
  CLI chain is absent from the image that serves traffic.
- `migrator` reuses the build dependencies and runs `prisma migrate deploy`. Compose starts it once,
  waits for exit 0, then starts `api`.
- `frontend/Dockerfile` builds Angular and copies the static output into `nginx:1.29-alpine`.

### Configuration

- Production configuration comes from `.env.production`, which is ignored by Git; only
  `.env.production.example` is tracked.
- `APP_ORIGIN` must be https and `DATABASE_URL` must not be the development default, or the API
  refuses to start.
- `TRUST_PROXY` is a hop count (`1` with nginx as the edge), never a bare `true`.

## Alternatives considered

- **Serve Angular from Express.** Removes nginx, but puts static-file caching, compression, SPA
  fallback and TLS-adjacent concerns into the application process. nginx does those better and keeps
  Node focused on the API.
- **Separate app and API origins.** Would make cookies cross-site and require a CSRF token and a
  relaxed `SameSite`; it contradicts ADR 0007 for no current benefit.
- **One image containing Node and nginx under a supervisor.** Fewer images, but two processes with
  different failure modes in one container, and the API image would still need the CLI or a separate
  migration path.
- **Run `prisma migrate deploy` from the API entrypoint.** Simple, but every API replica races to
  migrate on start, a failed migration takes down traffic instead of failing before it, and the
  runtime image would need the CLI. A one-shot job makes the ordering explicit.
- **Managed PostgreSQL, Kubernetes, multiple API instances.** Operational cost and failure modes that
  a single-host deployment does not justify yet. The topology can grow into them later.

## Consequences

- One origin preserves the cookie and CSRF design. Moving to a separate API origin is now an explicit
  architecture change, not a configuration tweak.
- The API image is smaller and does not carry the vulnerable Prisma/`effect` chain. The migration
  image does, but it runs briefly and does not serve requests.
- `migrate` re-runs on every `up`. It is idempotent and exits 0 with "No pending migrations".
- Only one API instance runs, so the in-memory sign-in limiter is correct today. Multiple instances
  require a shared store; that trigger is recorded in the [M11 review](../reviews/security-M11.md).
- Logs go to the container runtime. nginx adds request ids for proxied traffic and the API logs its
  own lines; collecting and shipping them is an operator concern, not part of this decision.
- A TLS terminator in front of nginx changes the correct `TRUST_PROXY` hop count. The runbook states
  this instead of presenting `1` as universal.
