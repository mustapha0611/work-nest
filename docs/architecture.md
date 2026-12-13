# WorkNest Architecture

## Current status

M12 is complete. A signed-in user can create a workspace, list the workspaces they belong to, read one,
and — depending on their role — list, add, promote, demote and remove members or leave, all behind a
reusable membership gate. Inside a workspace, members can list and read projects, and an `ADMIN` or
`OWNER` can create, edit, archive and restore them. Inside a project, every member can list, create and
update tasks, and an `ADMIN` or `OWNER` can soft-delete them. The workspace page opens with a dashboard
of live counts and recent tasks. The Angular workspace list, its create form, the detail header, the
dashboard, the members panel, the projects section and the project's tasks section are implemented,
along with a project detail route. The API publishes an OpenAPI 3.1 contract generated from its Zod
schemas. M10 recorded a scoped security review and an accessibility review; M11 added a production-like
Docker topology, request correlation and logging, and a measured performance baseline. M12 adds a
Chromium end-to-end suite that drives the real Angular app, proxy, API and PostgreSQL, plus a
three-job GitHub Actions pipeline. There is no
registration: members are added by the email of an existing account, and email invitations are
deferred, so the only ways to get an account today are the development seed and direct database
access.

## Authentication boundary

- A session is an opaque 32-byte token in an `HttpOnly` cookie. The database stores only its SHA-256
  hash, so a leaked database or backup cannot be replayed as a live session
  ([ADR 0007](decisions/0007-sessions.md)).
- `requireAuth` is the single gate for protected routes. It resolves the cookie to a user, rejects
  expired sessions, and rejects deactivated accounts. Handlers read `req.user`; they never parse the
  cookie themselves.
- The middleware answers "who are you" (401). Authorization — "may this user touch this resource?" —
  belongs to the feature and answers 403. Workspace routes add that layer through the membership gate
  described below.
- Passwords use argon2id. Sessions use SHA-256 for the reason above: high-entropy secrets do not need a
  deliberately slow hash, and adding one to every authenticated request would tax the whole API.
- Login failures are identical for an unknown email, a wrong password and a deactivated account, and
  the unknown-email path spends the same verification time as a real check. The endpoint does not
  reveal which accounts exist.
- Sign-in has two in-memory rate limits: per address + email (5 per 15 minutes) and per address (20 per
  15 minutes). The store is per process; moving to multiple API instances requires a shared store.
- `TRUST_PROXY` is a validated hop count (`1`–`10`) or empty, applied before any middleware reads
  `req.ip`. `true` fails startup. The production topology sets `1` because nginx is the single proxy
  and appends the peer address to `X-Forwarded-For`; a TLS terminator in front of nginx would require
  a higher count.
- Session lifetime is absolute (7 days by default) with no sliding renewal. The database row is the only
  clock the server trusts.

## API contract

- The OpenAPI 3.1 document is generated at startup from the Zod schemas the controllers use, so the
  request contract and the validation boundary cannot disagree ([ADR 0009](decisions/0009-openapi-generated-from-zod.md)).
  `backend/src/openapi/` owns the registry, component schemas, per-domain path modules and the docs
  router; it describes the Express routers and does not serve their traffic.
- `GET /api/openapi.json` is always mounted, because it is a contract rather than a secret.
  `GET /api/docs` (Swagger UI) is mounted only when `NODE_ENV !== 'production'`. The development route
  removes Helmet's CSP header for the Swagger bundle; the route does not exist in production.
- The cookie security scheme names the cookie from `Env.SESSION_COOKIE_NAME`, and the registry is built
  per app instance so tests with different configurations do not leak into each other.
- Request bodies reuse the validation schemas directly. Response components are hand-written next to
  the DTOs because the API returns mapped shapes, not Prisma rows.
- Coverage is an explicit expected-operation list (23 today), compared with the document in both
  directions. Express 5 does not expose mount paths, so there is no router-walk drift test; adding an
  endpoint means updating the path module and the list, and review is the backstop.
- Security and accessibility were reviewed at M10 as scoped passes, not certifications. Findings and
  their status live in [the security review](reviews/security-M10.md) and
  [the accessibility review](reviews/accessibility-M10.md); browser and assistive-technology cases
  remain `NOT RUN` in the [M10 QA guide](qa/M10-openapi-and-reviews.md).
- `loadEnv` now refuses to start production on an http `APP_ORIGIN` or the development `DATABASE_URL`.
  Every `/api` response carries `Cache-Control: no-store`; a malformed body is 400 and an oversized one
  is 413, not 500.

## Workspace tenancy and authorization

- `Membership` is the tenant boundary. Every workspace-scoped route mounts
  `createRequireWorkspaceRole(minimum)`, which validates the id, loads the caller's membership by the
  `(workspaceId, userId)` composite unique key, and attaches `req.membership = { workspaceId, role }`.
  The gate is the only writer of that field, and mounting it is what earns a request workspace access.
- The composite unique key makes the lookup one indexed query per request. A client-supplied
  `workspaceId` is an address, never proof of access, and services never accept a role from the
  request body.
- A signed-in non-member receives **404 `WORKSPACE_NOT_FOUND`**, not 403, so workspace ids cannot be
  probed. **403 `FORBIDDEN`** is reserved for a member whose role is too low.
- Roles form a strict hierarchy: `OWNER` (3) > `ADMIN` (2) > `MEMBER` (1). Acting on a member or
  granting a role requires a higher rank, except that an `OWNER` may grant `OWNER`. The full matrix
  is in [permissions.md](permissions.md).
- The last-owner invariant — a workspace always keeps at least one `OWNER` — is enforced in the
  service layer. Its count-then-write check runs inside a transaction but is not atomic
  under true concurrency; a database-level guard is deferred until there is evidence it is needed
  ([ADR 0008](decisions/0008-workspace-tenancy-and-roles.md)).
- Membership management endpoints (listing, adding, changing a role, removing or leaving) and the
  members panel are implemented. The client hides controls the caller's role cannot use, but every
  write is still re-checked by the service.

## Projects

- Project routes are mounted under `/api/workspaces/:workspaceId/projects` with
  `Router({ mergeParams: true })`, so `:workspaceId` reaches the same membership gate. A project
  route therefore has two proofs before it runs: a valid session and a membership row.
- The gate's `workspaceId` is the only scope a query uses. A project id from another workspace is
  **404 `PROJECT_NOT_FOUND`**, never 403, so project ids cannot be probed across tenants.
- `MEMBER` may list and read. `ADMIN` and `OWNER` may create, edit, archive and restore; the route
  gate enforces the minimum role and the service trusts `req.membership.role`.
- Projects are archived, never deleted ([ADR 0005](decisions/0005-no-hard-deletes.md)). Archive sets
  `status = ARCHIVED` and `archivedAt`; restore reverses both. Both actions are idempotent.
- The list filter (`active`, `archived`, `all`) and the `q` search narrow the workspace scope. Results
  are ordered by `id` descending and paged with a keyset cursor (`limit` defaults to 20, maximum 100).
  A cursor is the last id the caller already has, never a permission.

## Tasks

- Task routes mount at `/api/workspaces/:workspaceId/projects/:projectId/tasks`. The chain is
  explicit: `requireAuth`, then `createRequireWorkspaceRole('MEMBER')`, then `createRequireProject`,
  then the handler. Each step narrows the next, and every nested router sets `mergeParams: true`.
- `createRequireProject` loads the project with `id` **and** `req.membership.workspaceId`, then
  attaches `req.project = { id, workspaceId, status }`. A project id from another workspace is
  **404 `PROJECT_NOT_FOUND`**; a task id from another project is **404 `TASK_NOT_FOUND`**. Neither
  code confirms that the id exists elsewhere.
- Every task query filters `projectId` and `deletedAt: null`. `DELETE` stamps `deletedAt` instead of
  removing the row ([ADR 0005](decisions/0005-no-hard-deletes.md)); the deleted task then answers
  `404` and disappears from lists.
- `MEMBER` may list, read, create and update. Only `ADMIN` and `OWNER` may delete; the route gate
  enforces the minimum role and the service trusts `req.membership.role`.
- An assignee id must resolve to a `Membership` in the same workspace whose `User` is active.
  Otherwise the API answers **400 `ASSIGNEE_NOT_MEMBER`** and writes nothing, so a task can never
  reference another tenant's user.
- An archived project keeps its tasks readable but rejects create, update and delete with
  **409 `PROJECT_ARCHIVED`**. Archiving means "stop work", not "lose history".
- `dueDate` is a calendar day (`YYYY-MM-DD`) stored at UTC midnight, so it does not drift with a
  viewer's timezone. Status and priority default to `TODO` and `MEDIUM`.
- The list defaults to every status and priority, orders by `id` descending, and is paged with the
  same cursor contract as projects. The `status`, `priority` and `assignee` (`any`, `me`,
  `unassigned`, user id) filters and the `q` search narrow that authorised set; they can never widen
  it. Deleted tasks never match a page or a search.

## Search and pagination

- Both list endpoints accept `q`, `limit` and `cursor` and return `nextCursor`. The shared contract
  lives in `backend/src/lib/pagination.ts` so the two resources cannot drift.
- Paging is **keyset**, not offset: order by `id desc` and filter `id < cursor`. Primary keys are UUID
  v7, so id order is creation order. An offset would duplicate or skip rows when a row is inserted or
  deleted between requests; the keyset predicate is stable.
- The server fetches `limit + 1` rows. The extra row answers "is there another page?" without a second
  `count` query, and the last returned id becomes `nextCursor`.
- `q` compiles to `contains` with `mode: 'insensitive'`, which is `ILIKE '%q%'`. That cannot use a
  btree index. No trigram index is added yet: it is a Later step justified by measured slow queries,
  not by speculation. The existing `(workspaceId, status)` and `(projectId, status)` indexes still
  narrow the rows before the text predicate runs.
- The scope predicate is always applied first. Search, filters and a cursor can only remove rows from
  the authorised set; a cursor from another workspace still returns that workspace's rows only.

## Dashboard

- `GET /api/workspaces/:workspaceId/dashboard` is a read-only aggregation behind the same session and
  `MEMBER` membership gates as the rest of the workspace routes. The service receives only
  `req.membership.workspaceId`; a client cannot name another workspace in a body or filter.
- Project counts include every project in the workspace, grouped into active and archived. Task counts
  cover only `deletedAt: null` tasks whose project is `ACTIVE` in that workspace: archived projects
  keep their history, but they are not live work.
- `overdue` is a count, not a stored state: non-`DONE` tasks whose calendar `dueDate` is before today's
  UTC midnight. The same rule produces the per-row badge in the UI, so the number and the badges agree.
- The six counts and the recent-task query run in one read transaction. The numbers and the five rows
  therefore describe the same snapshot; a task created between two separate queries could otherwise be
  counted but never listed.
- Recent tasks are ordered by `id desc` and limited to five. UUID v7 ids are creation-ordered, so this
  is "newest first" without a second sort column. Each row embeds the project name and the narrow
  `{ id, displayName }` assignee shape; no email, session or internal column reaches the response.
- No migration or index was added. The existing `(workspaceId, status)` and `(projectId, status)`
  indexes narrow the scoped reads. There is no cache or polling yet: the dashboard loads with the
  workspace page, and caching waits for measured load rather than speculation.

## Testing and continuous integration

- Four layers, each answering a different question ([ADR 0012](decisions/0012-e2e-testing-and-ci.md),
  [Testing](testing.md)): unit tests with no database, database tests against `worknest_test`, browser
  tests against `worknest_e2e_test`, and manual QA guides for paths automation cannot reach.
- The browser suite is Playwright/Chromium only. It starts Express on `:3100` and the Angular dev
  server on `:4300`, whose `/api` proxy points at Express. One worker, `fullyParallel: false` and
  `retries: 0`, because tests mutate shared data and a retry would hide a defect.
- The database name must end in `_test`. `assertIsTestDatabase` refuses anything else before a
  connection is made, because both test harnesses truncate tables.
- `e2e-db.ts` creates, migrates, truncates and seeds `worknest_e2e_test` per run. `e2e-server.ts` sets
  `NODE_ENV=test`, ports, origin and database before importing `server.ts`, so a direct run cannot
  fall back to development configuration.
- A `setup` project signs in once per role and saves `storageState`; journeys reuse the cookie. This
  keeps the five-attempts-per-account sign-in limiter out of the test design. Every test creates
  uniquely named workspaces, projects and tasks.
- `.github/workflows/ci.yml` runs on push and pull request as three independent jobs: Quality,
  Database tests and Browser E2E. PostgreSQL 18.6 is a health-checked service container with
  job-scoped throwaway credentials; no repository secret is used. Only Chromium is installed.
- `DATABASE_URL` is set per job because `prisma.config.ts` requires it when Prisma loads the config,
  including `prisma generate`.
- A failed E2E job uploads `playwright-report/` and `test-results/` for seven days. A green run proves
  the commands and the workflow, not Firefox/WebKit, the production `Secure` cookie over HTTPS,
  automated accessibility, visual regression or performance budgets; those stay `NOT RUN` in the
  [M12 QA guide](qa/M12-e2e-and-ci.md).

## Deployment topology

`compose.prod.yaml` describes a single-host, single-instance deployment
([ADR 0010](decisions/0010-production-topology-and-migrations.md)):

```text
browser ──▶ web (nginx) ──▶ api (Node) ──▶ db (PostgreSQL)
                 │
                 └── Angular static files

migrate (one-shot) ──▶ db      # runs before api starts
```

- Only `web` publishes a host port. `api` and `db` are reachable only on the Compose network.
- nginx serves the Angular build, proxies `/api` unchanged, enables gzip, marks hashed assets
  immutable, marks HTML `no-cache`, and applies static-file security headers. API responses keep
  Helmet's headers; nginx does not add a second CSP or `X-Frame-Options`.
- The one-origin shape preserves the session cookie's first-party `SameSite=Lax` assumption from
  [ADR 0007](decisions/0007-sessions.md). TLS is expected from an edge terminator; this repository
  ships no certificate.
- `backend/Dockerfile` has `runtime` and `migrator` targets. The runtime image copies a pruned
  dependency tree and does not contain the Prisma CLI; the one-shot migration service uses the
  `migrator` target. The image audit and its evidence are in the
  [M11 security review](reviews/security-M11.md).
- `frontend/Dockerfile` builds Angular and copies the output into `nginx:1.29-alpine`.
- Configuration comes from `.env.production` (ignored by Git); only `.env.production.example` is
  tracked. The runbook is [deployment.md](deployment.md).

## Observability

- Every request receives an `X-Request-Id` before routing
  ([ADR 0011](decisions/0011-request-logging-and-correlation.md)). Without proxy trust a client value
  is ignored; behind nginx the proxy overwrites it with `$request_id`.
- One `request.completed` JSON line per non-health request records `requestId`, method, query-free
  path, status, duration, resolved `ip` and `userId` when authenticated. `/api/health` still gets an
  id but is not logged, so healthchecks do not dominate the stream.
- Unexpected 500s log the same `requestId` and `userId`. `logger.ts` recursively redacts keys that
  look like passwords, tokens, cookies, authorization, secrets or email.
- There are no metrics, traces, shipping, sampling or alerting. Logs stay in the container runtime.
  What to look at, what is never logged, and the adoption triggers are in
  [observability.md](observability.md).
- The performance ruler is `npm run perf:seed` plus `npm run perf:load`; the recorded baseline and
  query plans are in [performance.md](performance.md). No index was added because every measured plan
  was sub-millisecond at 1,020 live tasks.

## Boundaries

- `frontend/`: Angular application, UI behavior, and client-side state.
- `backend/`: Express API, validation, business rules, and persistence integration.
- `e2e/`: Playwright specs, shared fixtures and saved role state; the browser suite is not application
  code.
- `.github/workflows/`: the CI gate. It runs the same commands as `docs/testing.md`; it owns no
  application logic.
- `deploy/`: nginx server configuration and static-file security headers.
- `compose.prod.yaml`, `Dockerfile`s: the production-like build and runtime topology.
- PostgreSQL: relational data, defined by the Prisma schema and changed only through migrations.
- Prisma: schema, migrations, and typed database access, pinned to 7.10.1 and connected through the
  `@prisma/adapter-pg` driver adapter.

## Backend structure

```text
backend/
  prisma.config.ts       Prisma CLI config: schema path, migrations path, DATABASE_URL
  prisma/schema.prisma   Single source of truth for tables, relations and indexes
  prisma/migrations/     Generated SQL, applied in order and never edited by hand
  src/app.ts             createApp() builds the Express app; no port binding
  src/server.ts          Loads config, listens, handles signals and shutdown
  src/config/env.ts      Zod-validated environment contract
  src/lib/               Logger, HttpError, Prisma client, password hashing, session tokens, request ids
  src/middleware/        Error handler, 404 fallback, requireAuth, rate limiters, request logger
  src/modules/auth/      Login/logout/me, credential checks, session create/resolve/revoke
  src/modules/workspaces/ Workspace CRUD, membership management, role ranks, slug helpers and the tenancy gate
  src/modules/projects/   Workspace-scoped project CRUD, status filter, archive/restore and the project gate
  src/modules/tasks/      Project-scoped task CRUD, filters, soft delete and assignee validation
  src/modules/<domain>/  Route + controller (and services/data access when needed)
  src/openapi/           Registry, component schemas and path modules; generates /api/openapi.json
  src/openapi/docs-router.ts  Serves the contract always and Swagger UI outside production
  src/routes/index.ts    createApiRouter(env) mounts module routers under /api
  src/test/db/           Integration tests that need a live PostgreSQL
  scripts/perf-seed.ts   Development-only fixed performance dataset; refuses production
  scripts/load-test.mjs  Dependency-free closed-loop load baseline
  scripts/e2e-db.ts      Creates, migrates, resets and seeds worknest_e2e_test; refuses other names
  scripts/e2e-server.ts  Sets the E2E environment, then imports server.ts
  prisma/seed.ts         Development-only demo and teammate accounts; refuses to run in production
```

Rules:

- `app.ts` and `server.ts` stay separate so tests can drive the real middleware stack through
  Supertest without opening a socket.
- Routes map HTTP paths to controllers; controllers handle HTTP concerns; business rules belong in
  services. Add repositories only when a query layer earns its keep.
- Validate untrusted input at the boundary. Errors leave the process only as
  `{ error: { code, message } }`; unexpected errors become a generic `500`.
- Dependencies are injected into `createApp()` rather than read from module-level singletons, so
  tests can supply their own configuration.
- Security headers come from `helmet`; CORS allows only `APP_ORIGIN`, with credentials enabled so the
  browser sends the session cookie.
- `lib/prisma.ts` exposes `createPrismaClient(url)` plus a lazy process-wide client. Services call
  `getPrismaClient()`; `server.ts` disconnects it during shutdown.
- Environment-dependent behavior (cookie name, session lifetime, secure cookies) arrives through
  `Env`, so the same code is testable without changing global state.

## Data model

| Model        | Purpose                              | Key constraints                                                         |
| ------------ | ------------------------------------ | ----------------------------------------------------------------------- |
| `User`       | Account and author of tasks          | `email` unique; `deactivatedAt` null means active                       |
| `Session`    | One signed-in browser                | `tokenHash` unique; index `(userId)`; cascades from `User`              |
| `Workspace`  | Tenant boundary                      | `slug` unique                                                           |
| `Membership` | User's role inside a workspace       | unique `(workspaceId, userId)`, index `(userId)`                        |
| `Project`    | Grouping of tasks inside a workspace | index `(workspaceId, status)`                                           |
| `Task`       | Unit of work inside a project        | indexes `(projectId, status)`, `(projectId, createdAt)`, `(assigneeId)` |

- Primary keys are UUID v7, so ids sort by creation time and cannot be guessed from a URL. Session
  tokens are separate random values; a primary key is never used as a credential.
- `Session.tokenHash` stores the SHA-256 of the cookie token, never the token itself. A session is
  deleted on sign-out and cascades when its user row is removed.
- `User.deactivatedAt` is checked by `requireAuth` on every request, so deactivation takes effect even
  if a session row still exists.
- Expired session rows are not swept automatically today. They are small and ignored by lookups; a
  cleanup job becomes worthwhile once the table grows.
- **Projects are archived, tasks are soft-deleted**; neither has a delete path
  ([ADR 0005](decisions/0005-no-hard-deletes.md)). Every task query must filter `deletedAt: null`.
- Relation deletion behaviour is explicit: workspace cascades to memberships and projects, project
  cascades to tasks, a deleted assignee sets `Task.assigneeId` to null, and a user who created tasks
  cannot be deleted.
- "An assignee must be a member of the workspace" cannot be expressed without copying `workspaceId`
  onto `Task`. It is enforced in the task service on every create and update, not by the schema.

## Database workflow

```bash
npm run dev:backend            # expects PostgreSQL from docker compose
npm run db:generate -w backend # regenerate the typed client after a schema change
npm run db:migrate -w backend  # create and apply a migration during development
npm run db:deploy -w backend   # apply committed migrations, no schema authoring
npm run db:seed -w backend     # create or refresh the two development accounts
npm run test:db -w backend     # migrate worknest_test, then run *.db.test.ts
npm run e2e:db                 # create, migrate, reset and seed worknest_e2e_test
npm run e2e                    # the database step, then the Chromium journeys
```

`npm test` never touches a database. The `test:db` suite does, and it is the only check that proves
the schema and the migrations agree with each other. `npm run e2e` owns a second disposable database
and both test servers, so it can run beside a development stack.

## Frontend structure

```text
frontend/src/
  app/app.ts                 Root shell: router outlet only
  app/app.config.ts          Providers, including the session initializer
  app/app.routes.ts          Lazy routes, guarded by auth/guest guards
  app/core/auth/             Session state, HTTP calls, guards, error mapping
  app/core/health/           Health-check HTTP service
  app/core/workspaces/       Workspace HTTP contract and error mapping
  app/core/projects/         Project HTTP contract, models and error mapping
  app/core/tasks/            Task HTTP contract, models and error mapping
  app/features/auth/         Login page
  app/features/system-status/ API diagnostics page
  app/features/workspaces/   Workspace list and detail pages, including the members panel
  app/features/projects/     Projects section and project detail page
  app/features/tasks/        Tasks section hosted by the project detail page
  app/shared/ui/             Button, badge, text-field, select-field primitives
  styles.css                 Global reset and focus behaviour
  styles/tokens.css          Design tokens
```

Rules:

- Feature-first organization; `core/` for app-wide concerns, `shared/ui/` for reusable primitives.
- Components never call `HttpClient` directly. A service owns the endpoint, the response envelope,
  and the mapping to a domain model.
- Signal state is kept small and explicit; templates project it with `@if`/`@else if`.
- `/api` requests stay relative, so development relies on the proxy and production on serving both
  behind one origin.
- `AuthService` holds the one source of truth for the signed-in user. It exposes read-only signals;
  only login, logout and the startup session check may change them.
- `provideAppInitializer` resolves `GET /api/auth/me` before the first navigation, so `authGuard` and
  `guestGuard` can be synchronous. A failed check becomes "anonymous" rather than blocking bootstrap.
- The browser never reads the session token. The cookie is `HttpOnly`; `/me` is how the UI learns who
  the user is.

## Workflow orchestration

How agent work moves from a request to an approved result — roles, flow, phase states, and
permissions — is mapped in [orchestration.md](orchestration.md). The executable source of truth is
`.opencode/skills/orchestration/SKILL.md`.

## Decisions recorded

- npm workspaces: [ADR 0001](decisions/0001-monorepo-and-npm-workspaces.md)
- Runtime and TypeScript versions: [ADR 0002](decisions/0002-runtime-and-typescript-versions.md)
- PostgreSQL and Prisma versions: [ADR 0003](decisions/0003-postgresql-and-prisma-versions.md)
- One branch per concern: [ADR 0004](decisions/0004-branch-per-concern.md)
- Projects and tasks are never hard-deleted: [ADR 0005](decisions/0005-no-hard-deletes.md)
- Accounts are deactivated, not deleted: [ADR 0006](decisions/0006-user-deactivation.md)
- Database-backed opaque session tokens: [ADR 0007](decisions/0007-sessions.md)
- Workspace tenancy and role hierarchy: [ADR 0008](decisions/0008-workspace-tenancy-and-roles.md)
- OpenAPI document generated from Zod schemas: [ADR 0009](decisions/0009-openapi-generated-from-zod.md)
- One-origin production topology and one-shot migrations:
  [ADR 0010](decisions/0010-production-topology-and-migrations.md)
- Request correlation and one-line structured logging:
  [ADR 0011](decisions/0011-request-logging-and-correlation.md)
- Browser E2E tests and a three-job CI pipeline:
  [ADR 0012](decisions/0012-e2e-testing-and-ci.md)

## Decisions still open

- Angular styling and component strategy beyond plain CSS tokens.
- CSRF strategy if the API is ever served cross-origin from the app (see ADR 0007).
- A shared rate-limit store once more than one API instance runs, and a global API limiter once public
  traffic makes abuse observable.
- Scheduled pruning of expired session rows.
- Log shipping, sampling and alerting; adoption triggers are listed in
  [observability.md](observability.md).
- Unprivileged nginx and a read-only root filesystem for the `web` container.
- Removing `swagger-ui-express` from the production image by making its import dynamic.
- Required-check branch protection and a Chromium download cache for CI; both are repository or
  runner settings, not code, and wait for a stated need.
