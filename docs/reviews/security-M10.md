# Security review — M10

**Date:** 2026-12-11
**Scope:** the WorkNest API and the Angular client as they exist at M10.
**Reviewer:** orchestrator, following `.opencode/skills/auth-security-review`.
**Status:** scoped review, not a penetration test or a certification. Anything that could only be
proven by running a browser, a proxy, or a second host is marked **NOT RUN** and appears in the
[M10 QA guide](../qa/M10-openapi-and-reviews.md).

## 1. What was reviewed

### Assets

- Account credentials: `User.passwordHash` (argon2id) and the email that identifies the account.
- Session credentials: the opaque cookie token and its hashed `Session` row.
- Workspace data: membership, roles, projects and tasks of every workspace.
- Configuration: `DATABASE_URL`, `APP_ORIGIN`, `SESSION_COOKIE_NAME`, `SESSION_TTL_DAYS`.
- The build and deployment dependency graph.

### Actors

| Actor            | Can reach                      | Should never be able to                           |
| ---------------- | ------------------------------ | ------------------------------------------------- |
| Anonymous        | `/api/health`, `/auth/login`   | Read any workspace, project or task               |
| Authenticated    | own sessions and own profile   | Enumerate other accounts or workspaces            |
| Workspace MEMBER | reads, task create/update      | Admin actions, delete tasks, manage members       |
| Workspace ADMIN  | member/project/task management | Grant OWNER, change an OWNER, remove an OWNER     |
| Workspace OWNER  | full workspace control         | Escape the workspace boundary                     |
| Outsider         | nothing workspace-scoped       | Distinguish a hidden workspace from a missing one |

### Trust boundaries

1. **Browser → API.** Cookies, CORS, CSRF and CSP live here.
2. **Proxy → API.** TLS termination, client address and forwarded headers live here; this boundary
   has no code yet because there is no deployed proxy (M11).
3. **API → PostgreSQL.** Every identifier and role comes from the request; the service layer is the
   authority.
4. **Operator → process.** Environment variables and the dependency graph.

## 2. Controls verified

| Control                 | Evidence                                                                 | Result |
| ----------------------- | ------------------------------------------------------------------------ | ------ |
| Password hashing        | `backend/src/lib/password.ts` — argon2id, 64 MiB, t=3, p=4               | PASS   |
| Uniform sign-in failure | `auth.service.ts` returns one 401; `auth.db.test.ts` covers three causes | PASS   |
| Timing equalisation     | `spendPasswordVerificationTime` on unknown email                         | PASS   |
| Session token entropy   | 32 CSPRNG bytes in `lib/session-token.ts`                                | PASS   |
| Token at rest           | SHA-256 hash stored; plaintext only in the cookie (`session.service.ts`) | PASS   |
| Session expiry          | Database row is the clock; `auth.db.test.ts` expiry cases                | PASS   |
| Logout / revocation     | DELETE by hash; idempotent (`session.service.ts`, `auth.db.test.ts`)     | PASS   |
| Cookie attributes       | `HttpOnly`, `SameSite=Lax`, `Secure` in production (`session-cookie.ts`) | PASS   |
| Password never returned | `toPublicUser` mapper; `auth.types.ts`                                   | PASS   |
| Membership gate         | `workspace-access.ts`; 404 for non-members, 403 for low role             | PASS   |
| Project tenancy         | `project-access.ts` scopes `projectId` to the approved workspace         | PASS   |
| Object-level authz      | `workspaces.db.test.ts`, `projects.db.test.ts`, `tasks.db.test.ts`       | PASS   |
| Last-owner protection   | `workspaces.service.ts`; `workspaces.db.test.ts`                         | PASS   |
| Assignee is a member    | `tasks.service.ts` `assertAssignable`; cross-workspace case tested       | PASS   |
| Input validation        | Zod at every controller boundary; UUID params; bounded strings           | PASS   |
| Body size               | `express.json({ limit: '100kb' })` in `app.ts`                           | PASS   |
| Rate limiting           | Login per address and per address+account (`middleware/rate-limit.ts`)   | PASS   |
| CORS allowlist          | Exact `APP_ORIGIN`, credentials on (`app.ts`, `app.test.ts`)             | PASS   |
| Security headers        | `helmet()`; `x-powered-by` disabled (`app.test.ts`)                      | PASS   |
| Errors do not leak      | Central handler returns code/message only; malformed JSON is 400         | PASS   |
| Cross-workspace probing | 404, never 403, for a workspace the caller cannot see                    | PASS   |

## 3. Findings

Severity uses impact × reachability, not CVSS convenience. A finding that requires a build step the
server never performs is not ranked like one reachable from a request.

| ID  | Severity | Finding                                                         | Status                           |
| --- | -------- | --------------------------------------------------------------- | -------------------------------- |
| F1  | High     | Prisma CLI and `effect` are installed in the production graph   | **Fixed in M11**                 |
| F2  | Medium   | Production could start on development defaults                  | **Fixed**                        |
| F3  | Medium   | No trusted-proxy setting, so `req.ip` is wrong behind a proxy   | **Fixed in M11**                 |
| F4  | Medium   | Rate-limit counters are in memory and per process               | Accepted; multi-instance trigger |
| F5  | Low      | Authenticated responses had no cache directive                  | **Fixed**                        |
| F6  | Low      | An oversized body surfaced as a logged 500 instead of 413       | **Fixed**                        |
| F7  | Low      | CSRF protection is SameSite=Lax plus same-origin, with no token | Accepted                         |
| F8  | Low      | Only sign-in is rate limited; reads and writes are not          | Accepted; public-traffic trigger |
| F9  | Low      | Expired sessions are never pruned                               | Accepted; table-size trigger     |
| F10 | Low\*    | 8 moderate advisories in lint/build tooling                     | Deferred; tooling-bump trigger   |
| F11 | Info     | `/api/openapi.json` is public                                   | Accepted                         |
| F12 | Info     | Swagger UI runs without the app CSP in non-production           | Accepted                         |

\* Development-only; not present in a production install.

### F1 — Prisma CLI and `effect` in the production dependency graph

**Evidence.** `@prisma/client@7.10.1` declares `prisma` as an _optional peer_. Because the workspace
installs `prisma` as a devDependency, npm marks `prisma`, `@prisma/config` and `effect` as
`devOptional`, so `npm ci --omit=dev` keeps them. `npm audit --omit=dev` reports:

```text
effect  <=3.22.0
Severity: high
Effect: ReDoS in Schema.TemplateLiteral compiled regex - https://github.com/advisories/GHSA-7589-6fvf-x4pw
fix available via `npm audit fix --force`
Will install prisma@6.12.0, which is a breaking change
node_modules/effect
  @prisma/config  >=6.13.0-dev.1
  Depends on vulnerable versions of effect
  node_modules/@prisma/config
    prisma  >=6.13.0-dev.1
    Depends on vulnerable versions of @prisma/config
    node_modules/prisma

3 high severity vulnerabilities
```

**Impact.** The advisory is a ReDoS in a schema helper used while Prisma parses configuration. The
server process never imports that path and never spawns a Prisma command, so no request can trigger
it. The real cost is supply-chain surface: a production image carries a CLI it does not run.

**Remediation.** Do not downgrade to Prisma 6.12 (a breaking major change) just to satisfy audit. At
M11, build the production image with `npm ci --omit=dev --omit=peer` and confirm `prisma` is absent,
or keep the CLI only in the build stage of a multi-stage image. Re-check when Prisma publishes a 7.x
fix for `effect`.

**Trigger that makes it urgent:** any production deployment, or any code path that imports
`@prisma/config`/`effect` at runtime.

**M11 outcome — fixed.** The runtime image is built from a pruned `node_modules`
(`npm prune --omit=dev --omit=peer --omit=optional`). A filesystem audit inside `worknest-api:check`
confirms `prisma`, `@prisma/config`, `effect` and `typescript` are absent while `@prisma/client` is
present. The Prisma CLI remains only in the separate one-shot `migrate` image. See
[security-M11.md](security-M11.md) §3 and §5.

### F2 — Production could start on development defaults (fixed)

**Impact.** `APP_ORIGIN` defaulted to `http://localhost:4200` and `DATABASE_URL` to the local Docker
database with published development credentials in every environment. A production process that
forgot one variable would start in a misleading state instead of refusing to boot. That is a
configuration-integrity problem, not a direct breach, but it is exactly the class of mistake that
turns into one later.

**Fix.** `loadEnv` now refines the schema: when `NODE_ENV === 'production'`, `APP_ORIGIN` must be
`https://…` and `DATABASE_URL` must differ from the development default. The error names the
variable and never echoes the value, because the URL contains a password. Covered by
`backend/src/config/env.test.ts` (three new cases).

**Residual risk.** A value that is explicit but wrong (for example a staging database) is still
accepted. Only a deployment checklist can catch that, so the M11 runbook must include it.

### F3 — No trusted-proxy setting (fixed in M11)

**Evidence.** `backend/src/middleware/rate-limit.ts` keys on `req.ip` and documents `TRUST_PROXY`,
but `Env` has no such variable and `app.ts` never calls `app.set('trust proxy', …)`.

**Impact.** Behind a reverse proxy every request appears to come from the proxy, so the per-address
limiter becomes one shared bucket and the first 20 sign-in attempts from anyone lock out everyone for
15 minutes. If instead someone sets `trust proxy` to `true` without a known hop count, a client can
spoof `X-Forwarded-For` and bypass the limiter.

**Decision.** Deferred to M11 together with the deployment target. The fix is a validated setting
that accepts a hop count or a trusted subnet list, never a bare `true`. The code comment should not
imply the setting already exists; M11 replaces it.

**Trigger:** any reverse proxy, load balancer, or container platform in front of the API.

**M11 outcome — fixed.** `TRUST_PROXY` accepts only a hop count `1`–`10` or empty; a bare `true` fails
startup. nginx appends the peer address to `X-Forwarded-For`, and tests prove that with one trusted
hop `req.ip` is that appended address while a direct client's header is ignored. A spoofed header
cannot rotate the sign-in limiter key. See [security-M11.md](security-M11.md) §4.

### F4 — In-memory rate-limit counters (deferred)

**Impact.** Each process has its own counters, so N instances allow N × the configured limit. It also
resets on restart. For a single-instance deployment this is correct and cheap.

**Remediation.** A shared store (Redis) once the API runs more than one instance. That is an
operational dependency with its own failure mode, so it waits for the deployment shape.

**Trigger:** more than one API instance, or an observed credential-stuffing pattern.

**M11 outcome — still deferred.** The production topology runs one API instance, so per-process
counters match the deployment. A shared store is required before any second instance is added; that
trigger is recorded in [security-M11.md](security-M11.md) §6.

### F5 — Authenticated responses had no cache directive (fixed)

**Impact.** `/api` responses carry user-specific data and some set a session cookie. Without
`Cache-Control`, a browser or shared proxy is free to apply its heuristics, and a response could be
written to disk and later read by another local user.

**Fix.** `app.ts` sets `Cache-Control: no-store` for every `/api` response before routing, so 4xx
responses inherit it too. Covered by two cases in `app.test.ts`. The development docs page also
receives the header; that is harmless and intentional.

### F6 — Oversized body was a 500 (fixed)

**Evidence.** `express.json` throws an error with `status: 413`, but the error handler only mapped
`status === 400`. Everything else became a logged `INTERNAL_ERROR` with a 500.

**Impact.** A client mistake was reported as a server fault, polluting logs and hiding real 500s. No
data leaked, because the generic message was returned.

**Fix.** `middleware/error-handler.ts` maps 413 to `PAYLOAD_TOO_LARGE`, and `app.test.ts` sends a
200 KB password to prove the status and error code.

### F7 — CSRF relies on SameSite=Lax (accepted)

**Evidence.** ADR 0007 and `session-cookie.ts` document the assumption: the API and the app share an
origin, so `SameSite=Lax` blocks cross-site POSTs, and no state-changing endpoint is a GET.

**Residual risk.** Lax does not protect a future `SameSite=None` cookie, a cross-origin API, or a
browser that ignores the attribute. Any of those needs a double-submit CSRF token and an `Origin`
check on mutations.

**Trigger:** serving the API from a different origin than the app, or loosening `SameSite`.

### F8 — Only sign-in is rate limited (accepted)

**Impact.** An authenticated account can issue reads and writes as fast as the server answers. There
is no global limiter, so an abusive client can consume CPU and database connections.

**Remediation.** A coarse per-account/IP limiter on `/api` once there is a deployment to observe. The
permission model keeps the blast radius to data the caller can already see; the risk is availability,
not confidentiality.

**Trigger:** public deployment, or a measured latency/connection problem.

**M11 outcome — still deferred.** No public traffic has been observed, and the single-instance
topology is not exposed outside the host. See [security-M11.md](security-M11.md) §6.

### F9 — Expired sessions are never pruned (accepted)

**Impact.** `findSessionUser` refuses an expired row, so it is not a valid credential. The rows
accumulate, which is a storage and index-size issue rather than an access-control one.

**Remediation.** A periodic `deleteMany({ expiresAt: { lte: now } })` job. Add it with the first
scheduled-work mechanism (M11 or later); a request-time delete would add a write to every read.

**M11 outcome — still deferred.** No scheduled-work mechanism exists yet, and adding a request-time
delete would trade a storage issue for write load on every session check. Trigger: `Session` table
size or a retention requirement. See [security-M11.md](security-M11.md) §6.

### F10 — Eight moderate advisories in development tooling (deferred)

`npm audit` (with dev dependencies) ends with:

```text
11 vulnerabilities (8 moderate, 3 high)
```

Seven of the eight moderate findings are the `minimatch` chain under `typescript-eslint`/`eslint`;
the fix requires `typescript-eslint@8.75.0`, outside the pinned `8.72.1`. These packages run on a
developer machine during lint, never in the server process. Plan a deliberate tooling bump in M11
rather than `npm audit fix --force`.

The non-breaking part of the audit was applied in this milestone: `cross-spawn` 7.0.6 → 7.1.2
(clears the critical and two high Windows command-injection advisories), `css-what` 8.0.0 → 8.1.0,
`@eslint/config-array` 0.23.5 → 0.23.7 with `minimatch` 11.0.12. `npm audit --omit=dev` went from
1 critical + 3 high to the 3 high F1 findings above.

**M11 outcome — still deferred.** `npm audit --omit=dev` was rerun and recorded in
[security-M11.md](security-M11.md) §5; the three high findings are the build-only F1 chain, now absent
from the runtime image. The moderate dev-tooling chain remains until a deliberate
`typescript-eslint` bump; it never ships in the server image.

### F11 — Public OpenAPI document (accepted)

`GET /api/openapi.json` needs no session. It describes routes, status codes and schemas, and
contains no account data, cookie value or secret. Hiding a contract that anyone can infer from the
running API would add friction without adding security. The test `openapi.test.ts` asserts the
document contains no `passwordHash`, `sessionToken` or cookie value.

### F12 — Swagger UI without CSP in non-production (accepted)

`docs-router.ts` removes `Content-Security-Policy` only on `/docs`, and only mounts the route when
`NODE_ENV !== 'production'`. In production the route is not registered at all (`openapi.test.ts`
proves the 404). The exception is narrow and cannot be reached in a production process.

## 4. Review limitations

- No penetration test, fuzzing, or manual browser CSRF attempt was run.
- No proxy or multi-instance behaviour was exercised; F3 and F4 are reasoned from code.
- Dependency findings reflect the registry at 2026-12-11, not a long-term guarantee.
- The review covers the code in this repository, not the operating system, TLS configuration, or
  database server settings.

## 5. Follow-ups carried into M11

1. Build the production image without the Prisma CLI; re-audit the image, not only the workspace.
2. Add a validated `TRUST_PROXY` setting together with the proxy choice.
3. Add a shared rate-limit store if more than one instance is planned.
4. Schedule expired-session cleanup.
5. Bump `typescript-eslint` deliberately and re-run lint/tests.
6. Add a global API limiter once traffic can be observed.
