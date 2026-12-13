# WorkNest

A learning-first, production-minded team project and task management platform.

The repository now contains the application skeleton, the database schema, the authentication
flow, workspaces with membership and roles, projects, project-scoped tasks, and a workspace dashboard
across API and Angular screens. The API publishes an OpenAPI 3.1 contract generated from its Zod
schemas, with a development Swagger UI. M11 adds a production-like Docker topology, request
correlation and logging, and a measured performance baseline. M12 adds Chromium end-to-end tests and
a GitHub Actions pipeline that runs the quality gate on every push and pull request.

## Stack

| Layer       | Choice                                                        |
| ----------- | ------------------------------------------------------------- |
| Frontend    | Angular 22, standalone APIs, signals, zoneless, plain CSS     |
| Backend     | Node.js 24, Express 5, TypeScript 5.9, ESM                    |
| Frontend TS | TypeScript 6.0.3 (required by Angular 22)                     |
| Database    | PostgreSQL 18.6 in Docker, Prisma 7 (from the data milestone) |
| Tests       | Vitest + Supertest (API), Angular builder (web), Playwright   |

Frontend and backend intentionally use different TypeScript versions. See
[ADR 0002](docs/decisions/0002-runtime-and-typescript-versions.md).

## Prerequisites

- Node.js `24.15.0` (see `.nvmrc`) and npm `>=11`
- Docker Desktop, for the local PostgreSQL container

```powershell
nvm use 24.15.0
node --version   # v24.15.0
```

## Setup

```powershell
npm install                 # one install for both workspaces
docker compose up -d --wait # PostgreSQL 18.6 on localhost:5432
```

The database volume creates two databases on first start:

- `worknest` for development
- `worknest_test` for automated tests

The backend reads `backend/.env`, which is not committed. Create it from the documented variables:

```powershell
Copy-Item .env.example backend/.env
```

Every backend variable has a development-safe default, so the API also starts without a `.env`
file. Production deployments must set the values explicitly.

## Commands

Run from the repository root.

| Command                                                          | What it does                                           |
| ---------------------------------------------------------------- | ------------------------------------------------------ |
| `npm run dev`                                                    | Runs the API on `:3000` and the Angular app on `:4200` |
| `npm run dev:backend`                                            | API only                                               |
| `npm run dev:frontend`                                           | Angular app only                                       |
| `npm run build`                                                  | Production builds for both workspaces                  |
| `npm test`                                                       | API tests, then Angular unit tests                     |
| `npm run lint`                                                   | ESLint for both workspaces                             |
| `npm run typecheck`                                              | TypeScript checks for both workspaces                  |
| `npm run format`                                                 | Prettier across the repository                         |
| `npm run format:check`                                           | Prettier check only, as used by CI                     |
| `npm run test:db -w backend`                                     | Migrates `worknest_test`, then runs the DB tests       |
| `npm run e2e`                                                    | Resets `worknest_e2e_test` and runs the Chromium suite |
| `npm run e2e:db`                                                 | Only prepares the E2E database                         |
| `npm run e2e:ui`                                                 | Playwright UI after preparing the E2E database         |
| `npm run db:seed -w backend`                                     | Creates or refreshes the two development accounts      |
| `npm run perf:seed -w backend`                                   | Creates the fixed `perf-lab` performance dataset       |
| `npm run perf:load -w backend -- --duration 10 --concurrency 10` | Runs the read baseline                                 |

The Angular dev server proxies `/api` to `http://localhost:3000` (`frontend/proxy.conf.json`), so
the browser only ever talks to one origin during development.

Open `http://localhost:4200` — an anonymous visitor is redirected to the login screen. The diagnostics
page at `/status` reports whether the API is reachable.

The browser suite uses its own ports (`:3100` API, `:4300` web) and its own disposable database, so it
does not disturb a running development server. See [Testing](docs/testing.md) for each test layer and
the data-isolation rules.

## Continuous integration

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push and pull request. Three
independent jobs cover the quality gate, the database suite and the Chromium journeys, with
PostgreSQL 18.6 as a service container. A failed E2E job uploads its Playwright report and traces for
seven days. No repository secret is required.

[Testing](docs/testing.md#reproduce-ci-locally) lists the same commands in the same order, so a local
run is the closest reproduction of the workflow.

## Signing in

Seed the development accounts:

```powershell
npm run db:seed -w backend
```

That creates two development accounts, in the development database only; the script refuses to run
with `NODE_ENV=production`:

| Email                     | Password            | Use                                                                      |
| ------------------------- | ------------------- | ------------------------------------------------------------------------ |
| `demo@worknest.local`     | `worknest-demo`     | Signs in and creates workspaces                                          |
| `teammate@worknest.local` | `worknest-teammate` | Added to a workspace from the members panel to test membership and roles |

Sign in at `http://localhost:4200/login`. The app calls `GET /api/auth/me` on startup to restore an
existing session, and login sets an `HttpOnly` session cookie that JavaScript cannot read.

To try membership by hand:

1. Sign in as `demo@worknest.local`, create a workspace, and open it.
2. In **Members**, add `teammate@worknest.local` as `MEMBER`.
3. Sign out, then sign in as `teammate@worknest.local`; the workspace appears in their list.
4. Sign back in as the demo account to change the role, remove the member, or leave.

There are no invitations: the second account must already exist, which is why the seed creates it.
Role rules and refusal codes are in [Workspace permissions](docs/permissions.md). The full
click-through, including the refusals the UI hides, is the
[M5 QA guide](docs/qa/M5-workspaces.md).

Inside a workspace, the **Projects** section lists active projects by default, offers an
Active/Archived/All filter, and searches names and descriptions. Results load 20 at a time with **Load
more**. An `ADMIN` or `OWNER` can create, edit, archive and restore; a `MEMBER` can view. Projects are
archived, never deleted. The manual path is the [M6 QA guide](docs/qa/M6-projects.md) plus the
[M8 search and pagination guide](docs/qa/M8-search-pagination.md).

A project's detail page hosts its **Tasks** section. Every member can create tasks and change status
or priority inline; an `ADMIN` or `OWNER` can delete. Tasks are filtered by status, priority and
assignee, searchable by title and description, and loaded 20 at a time. Deletion is soft, so history
survives. An archived project keeps its tasks readable but read-only. The manual path is the
[M7 QA guide](docs/qa/M7-tasks.md) plus the
[M8 search and pagination guide](docs/qa/M8-search-pagination.md).

The workspace page opens with an **Overview** dashboard: active and archived project counts, to-do,
in-progress, done and overdue task counts, and the five newest tasks across active projects. Archived
projects keep their history but are excluded from live task numbers; soft-deleted tasks disappear
from every count. The manual path is the [M9 dashboard guide](docs/qa/M9-dashboard.md).

The endpoints, status codes and cookie behaviour are documented in
[API conventions](docs/api-conventions.md#authentication).

## API documentation

The running API serves its machine-readable contract at `GET /api/openapi.json` (OpenAPI 3.1) and an
interactive reference at `http://localhost:3000/api/docs` during development. The contract is generated
from the same Zod schemas that validate requests, so it cannot describe a body the server would reject
([ADR 0009](docs/decisions/0009-openapi-generated-from-zod.md)).

`/api/docs` is not mounted when `NODE_ENV=production`; `/api/openapi.json` stays available because it
is a contract, not a secret. M10 also recorded a [security review](docs/reviews/security-M10.md) and an
[accessibility review](docs/reviews/accessibility-M10.md); browser and assistive-technology checks are
`NOT RUN` in the [M10 QA guide](docs/qa/M10-openapi-and-reviews.md).

## Production-like deployment

`compose.prod.yaml` runs PostgreSQL, a one-shot migration job, the API and nginx. Only nginx publishes
a host port, so the browser sees one origin and the session cookie stays first-party.

```powershell
Copy-Item .env.production.example .env.production   # then replace every value
docker compose --env-file .env.production -f compose.prod.yaml build
docker compose --env-file .env.production -f compose.prod.yaml up -d
```

`migrate` must exit 0 before `api` starts; `db`, `api` and `web` should become healthy. TLS is
expected from an edge terminator — the stack itself serves HTTP, and production cookies are `Secure`,
so a full browser sign-in needs HTTPS. The full runbook, backup note and rollback guidance are in
[Deployment](docs/deployment.md).

## Observability and performance

- Every non-health API request logs one JSON line with `requestId`, method, query-free path, status,
  duration, resolved IP and `userId`. The same id is returned in `X-Request-Id`. See
  [Observability](docs/observability.md) and
  [ADR 0011](docs/decisions/0011-request-logging-and-correlation.md).
- `npm run perf:seed -w backend` creates a reproducible dataset; `npm run perf:load -w backend`
  measures four read endpoints and prints p50/p95/p99 and throughput. The recorded baseline, plans and
  the no-new-index decision are in [Performance](docs/performance.md).
- M11 closes the deployment findings from M10 in a [security review](docs/reviews/security-M11.md);
  the manual script is the [M11 QA guide](docs/qa/M11-deployment-observability.md).

## Project structure

```text
backend/
  src/
    app.ts              Express app factory (no port binding)
    server.ts           Process lifecycle: listen, signals, shutdown
    config/env.ts       Environment validation
    lib/                Shared helpers (logger, HTTP error, passwords, session tokens)
    middleware/         Error handling, 404 fallback, requireAuth, rate limiters
    modules/auth/       Login, logout, me, and session create/resolve/revoke
    modules/health/     Health route and controller
    modules/workspaces/ Workspace and membership routes, role rules and tenancy gate
    modules/projects/   Project routes, archive/restore and the scoped project gate
    modules/tasks/      Project-scoped task routes, filters and soft delete
    openapi/            Registry and path modules; serves /api/openapi.json and dev Swagger UI
    routes/             Mounts module routers under /api
frontend/
  src/app/core/         App-wide auth state, guards and HTTP services for workspaces, projects, tasks and the dashboard
  src/app/features/     Login, workspace list/detail, dashboard, projects, tasks and API status screens
  src/app/shared/ui/    Button, badge, text-field and select-field primitives
  src/app/app.routes.ts Route table (lazy feature routes)
  src/app/              Root shell and application configuration
  proxy.conf.json       Dev-server proxy to the API
docs/                   Architecture, API conventions, design system, permissions, ADRs, learning notes
```

## Documentation

- [Architecture](docs/architecture.md)
- [API conventions](docs/api-conventions.md)
- [Deployment](docs/deployment.md)
- [Observability](docs/observability.md)
- [Performance baseline](docs/performance.md)
- [Testing](docs/testing.md)
- [Design system](docs/design-system.md)
- [QA guides](docs/qa/README.md) — manual verification scripts, one per milestone
- [Security review (M10)](docs/reviews/security-M10.md)
- [Security review (M11)](docs/reviews/security-M11.md)
- [Accessibility review (M10)](docs/reviews/accessibility-M10.md)
- [Decision records](docs/decisions/)
- [Learning notes](docs/learning/README.md) — why the code is shaped this way, plus exercises

## Roadmap

M12 is complete. The next milestone is scoped after this one is approved; the table lists what each
milestone delivered.

| Milestone | Scope                                                       |
| --------- | ----------------------------------------------------------- |
| M0        | Repository, tooling, and local database                     |
| M1        | Angular + Express skeleton with a health check              |
| M2        | Design tokens and shared UI primitives                      |
| M3        | Prisma schema and migrations                                |
| M4        | Authentication with database-backed sessions and a login UI |
| M5        | Workspaces, membership, roles, and the members panel        |
| M6        | Projects                                                    |
| M7        | Tasks                                                       |
| M8        | Search and cursor pagination for projects and tasks         |
| M9        | Workspace dashboard with live counts and recent tasks       |
| M10       | OpenAPI contract, security review and accessibility review  |
| M11       | Production topology, observability and performance baseline |
| M12       | Browser E2E tests and a GitHub Actions CI pipeline          |
