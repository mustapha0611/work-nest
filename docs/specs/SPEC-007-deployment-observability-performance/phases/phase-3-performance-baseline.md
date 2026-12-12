# Phase 3: Performance baseline

**Status:** validated
**Depends on:** Phase 1 (topology), Phase 2 (request ids help correlate slow requests)

## Goal

Produce a reproducible baseline from a known dataset, so the next performance change is justified by
numbers instead of intuition. The milestone records p50/p95/p99 latency, requests per second and the
`EXPLAIN` plan for each measured read. It adds an index only if a plan shows a real problem.

## Files

### Create

- `backend/scripts/perf-seed.ts` — development-only dataset, refuses production.
- `backend/scripts/load-test.mjs` — login, discover ids, run closed-loop workers, print percentiles.
- `docs/performance.md` — dataset, command, environment, results and plan analysis.
- `backend/scripts/perf-seed.test.ts`? Only if extraction makes a pure function worth testing;
  otherwise the script is verified by running it and querying counts.

### Modify

- `backend/package.json` — `perf:seed` and `perf:load` scripts (no dependency).
- `.gitignore` — ignore any local perf artifact such as `backend/.perf-dataset.json`.
- `frontend/angular.json` — only if a budget or output setting actually needs to change (likely not).

### Do not touch

- Prisma schema unless a measured index change is approved as its own migration.
- Application services, DTOs or list behavior. This phase measures; it does not redesign.
- nginx compression/caching beyond the settings planned in Phase 1.

## Requirements

- The seed is deterministic (fixed pseudo-random sequence), idempotent (reuses its own workspace),
  and refuses to run when `NODE_ENV === 'production'`.
- Dataset: one workspace with 3 members, 10 active projects and 1 archived project, 100 tasks per
  active project (1,000 live tasks), mixed statuses, priorities, assignees and due dates.
- The seed prints the workspace id, project id, counts and the account to sign in with.
- The load script signs in once, discovers the workspace and project through the API, and measures:
  - `GET /api/auth/me`
  - `GET /api/workspaces/:id/dashboard`
  - `GET /api/workspaces/:id/projects?limit=20`
  - `GET /api/workspaces/:id/projects/:id/tasks?limit=20`
- The load script reports, per endpoint: requests, errors, RPS, min, p50, p95, p99, max and status
  counts. It exits non-zero if any request failed.
- Concurrency and duration are flags; defaults are documented. The measurement is closed-loop, so
  throughput is a function of both the server and the client machine.
- `EXPLAIN (ANALYZE, BUFFERS)` plans are captured for the task list, project list and dashboard
  counts, with the dataset size stated.
- Any index recommendation names the query, the current plan cost, the proposed index and the
  expected trade-off (write cost, size).

## Acceptance criteria

- [x] The seed can run twice without duplicating its workspace or tasks.
- [x] The seed refuses `NODE_ENV=production` with a clear message.
- [x] The load script runs against the development API and prints all four endpoints.
- [x] Results are recorded in `docs/performance.md` with date, machine, dataset and command.
- [x] `EXPLAIN` output is recorded verbatim (trimmed to the relevant lines).
- [x] The index decision is explicit: added with justification or not added with evidence.
- [x] A failed request makes the load script exit non-zero.

## Validation

```text
npm run typecheck
npm run lint
npm test -w backend
npm run perf:seed -w backend
npm run perf:load -w backend -- --duration 10 --concurrency 10
docker exec worknest-db psql -U worknest -d worknest -c "EXPLAIN (ANALYZE, BUFFERS) SELECT ..."
npm run format:check
```

## Notes for the implementer

- The API is development-mode for the baseline, so argon2 login cost is excluded by signing in once.
- Node's global `fetch` keeps connections alive; `headers.getSetCookie()` returns the login cookie.
- Percentiles: sort the durations and take the nearest-rank index, not a moving average.
- Do not run the load test with a concurrency so high that the client itself is the bottleneck.
  Start at 10 and record what happened.
- The dashboard endpoint path is `/api/workspaces/:workspaceId/dashboard`; confirm against the route
  file before writing the script.
- Do not add a trigram index for `ILIKE` search in this phase; search is not part of the baseline.
