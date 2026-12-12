# Performance baseline

This is the M11 baseline for the read endpoints the workspace UI depends on. It exists so the next
performance change can be justified with the same measurement, not with intuition.

It is **not** a capacity promise. The run is one API process on one developer machine against a
Dockerized development database, using a closed-loop client. Throughput therefore includes the client
machine's own cost. Treat the numbers as a fixed ruler for before/after comparison on this machine.

## Dataset

Created by `backend/scripts/perf-seed.ts`. The seed owns one workspace (`perf-lab`) and resets only
that workspace's projects and tasks on every run, so the shape is reproducible and the workspace id
stays stable.

| Item                | Value                                        |
| ------------------- | -------------------------------------------- |
| Workspace           | `perf-lab` (3 members)                       |
| Active projects     | 10                                           |
| Archived projects   | 1                                            |
| Live tasks          | 1,020 (100 per active project, 20 archived)  |
| Soft-deleted tasks  | 44                                           |
| Task status mix     | TODO / IN_PROGRESS / DONE, round-robin       |
| Priority mix        | LOW / MEDIUM / HIGH / URGENT, rotated        |
| Assignees           | every third task unassigned, otherwise mixed |
| Due dates           | spread over 60 days from 2026-01-01          |
| Sign-in for the run | `perf-owner@worknest.local`                  |

The first seed run reported:

```text
Performance dataset ready.
  workspace: 01a26a59-262e-7038-929b-7e9c87ec76d6 (perf-lab)
  first project: 01a26a5b-8e4f-760c-94a4-f719ebdf45d2
  projects: 11 (10 active, 1 archived)
  live tasks: 1020
  sign in: perf-owner@worknest.local / worknest-perf-owner
  dataset is reset on every perf:seed run; development only.
```

Running it twice produced the same counts (10 active, 1 archived, 1,020 live, 44 soft-deleted,
3 members). Project ids change on each reset; the workspace id does not.

## Environment

| Component | Value                                                   |
| --------- | ------------------------------------------------------- |
| Date      | 2026-12-12                                              |
| OS        | Windows 11 Pro 10.0.26300                               |
| CPU       | 11th Gen Intel Core i7-1185G7, 4 cores / 8 threads      |
| RAM       | 15.4 GB                                                 |
| Node      | v24.15.0                                                |
| npm       | 11.12.1                                                 |
| API       | development mode (`tsx watch`), `http://localhost:3000` |
| Database  | PostgreSQL 18.6 in Docker (`worknest-db`), same host    |

Sign-in happens once, before warmup, so argon2's cost is not part of the measurement. Session
validation is part of every measured request.

## Reproduce

```powershell
# 1. Ensure the development database and API are running.
docker compose up -d
npm run dev -w backend

# 2. Create the dataset (development only; refuses NODE_ENV=production).
npm run perf:seed -w backend

# 3. Measure.
npm run perf:load -w backend -- --duration 10 --concurrency 10
```

Flags: `--base-url` (default `http://localhost:3000`), `--duration` (10s), `--concurrency` (10),
`--warmup` (3s), `--email`, `--password`, `--workspace` (slug, default `perf-lab`).

The load script signs in, discovers the workspace and one active project through the API, then runs
`concurrency` closed-loop workers that cycle through four endpoints. It exits non-zero if any request
fails. No measurement dependency is installed; it uses Node's `fetch` and `perf_hooks`.

## Results

Command:

```text
npm run perf:load -w backend -- --duration 10 --concurrency 10
```

Recorded output (2026-12-12):

```text
Elapsed:      10.1s
Throughput:   224.07 req/s
Requests:     2263
Errors:       0 (0%)
Statuses:     {"200":2263}
Latency:      p50 36.29ms  p95 96.66ms  p99 119.01ms  max 227.93ms  mean 44.43ms

endpoint   requests  errors  req/s   min ms  p50 ms  p95 ms  p99 ms  max ms  statuses
---------  --------  ------  ------  ------  ------  ------  ------  ------  --------
overall    2263      0       224.07  9.71    36.29   96.66   119.01  227.93  200:2263
auth/me    570       0       56.44   9.71    18.51   29.65   36.32   102.51  200:570
dashboard  569       0       56.34   50.54   78.86   113.58  148.21  227.93  200:569
projects   563       0       55.75   11.17   30.24   45.47   63.7    147.28  200:563
tasks      561       0       55.55   18.86   44.25   60.47   94.01   182.22  200:561
```

## Query plans

Captured with `EXPLAIN (ANALYZE, BUFFERS)` through `docker exec -i worknest-db psql -U worknest -d
worknest`, against the same dataset. Output is trimmed to the plan shape and timing; planning time is
omitted because it was measured under a cold-ish cache and is not the subject.

### Task list

Query shape: `WHERE "projectId" = $1 AND "deletedAt" IS NULL ORDER BY "id" DESC LIMIT 21`.

```text
Limit  (cost=0.28..33.39 rows=21 width=179) (actual time=0.031..0.038 rows=21.00 loops=1)
  Buffers: shared hit=4
  ->  Index Scan Backward using "Task_pkey" on "Task"
        (cost=0.28..157.95 rows=100 width=179) (actual time=0.030..0.035 rows=21.00 loops=1)
        Filter: (("deletedAt" IS NULL) AND ("projectId" = $1::uuid))
        Rows Removed by Filter: 28
        Index Searches: 1
        Buffers: shared hit=4
Execution Time: 0.123 ms
```

### Project list

Query shape: `WHERE "workspaceId" = $1 AND "status" = 'ACTIVE' ORDER BY "id" DESC LIMIT 21`.

```text
Limit  (cost=1.35..1.37 rows=10 width=120) (actual time=0.052..0.055 rows=10.00 loops=1)
  ->  Sort  (Sort Key: id DESC, quicksort, Memory: 27kB)
        ->  Seq Scan on "Project"  (cost=0.00..1.18 rows=10 width=120)
              Filter: (("workspaceId" = $1::uuid) AND (status = 'ACTIVE'::"ProjectStatus"))
              Rows Removed by Filter: 2
Execution Time: 0.084 ms
```

An earlier capture with a colder table chose the existing `Project_workspaceId_status_idx` index
instead of the sequential scan. Both plans are sub-0.1 ms; the planner switching between them on a
12-row table is expected and not a problem.

### Dashboard counts

Project counts:

```text
Aggregate  (cost=1.20..1.21 rows=1 width=8) (actual time=0.025..0.026 rows=1.00 loops=1)
  ->  Seq Scan on "Project"
        Filter: (("workspaceId" = $1::uuid) AND (status = 'ACTIVE'::"ProjectStatus"))
        Rows Removed by Filter: 2
Execution Time: 0.063 ms
```

Live task count by status:

```text
Aggregate  (cost=92.56..92.57 rows=1 width=8) (actual time=0.370..0.372 rows=1.00 loops=1)
  Buffers: shared hit=77
  ->  Hash Join  (Hash Cond: ("Task"."projectId" = "Project".id))
        ->  Seq Scan on "Task"
              Filter: (("deletedAt" IS NULL) AND (status = 'TODO'::"TaskStatus"))
              Rows Removed by Filter: 718
        ->  Hash  (Seq Scan on "Project", 10 rows)
Execution Time: 0.422 ms
```

Overdue live tasks: same hash join shape, `Execution Time: 0.845 ms`.

Recent tasks (latest 5 across active projects):

```text
Limit  (cost=0.42..1.49 rows=5 width=179) (actual time=0.122..0.130 rows=5.00 loops=1)
  ->  Nested Loop
        ->  Index Scan Backward using "Task_pkey" on "Task" t
              Filter: ("deletedAt" IS NULL)
              Rows Removed by Filter: 8
        ->  Memoize  (Hits: 23  Misses: 2)
              ->  Index Scan using "Project_pkey" on "Project" p
                    Index Cond: (id = t."projectId")
Execution Time: 0.195 ms
```

## Index decision

**No index was added.** The plans do not support one yet:

- The task list is served by a backward primary-key scan in 0.12 ms. It reads 49 index entries to
  return 21 rows because recent tasks from other projects are interleaved. A composite
  `(projectId, deletedAt, id)` index could remove that filter, but it would add write cost to every
  task insert/update to save a fraction of a millisecond on 1,020 rows. Not justified.
- The project list touches 12 rows and runs in 0.08 ms. The existing
  `Project_workspaceId_status_idx` is enough; the planner may prefer a sequential scan at this size.
- Dashboard task counts scan the 1,065-row task table in under 1 ms. The existing
  `Task_projectId_createdAt_idx` was used in one capture and a sequential scan in another. Both are
  cheap. A partial index would only pay off at a much larger task table.
- Recent tasks uses the primary key and a memoized project lookup in 0.2 ms.

The current indexes already cover the access patterns that matter: tenancy
(`Project.workspaceId`), task listing (`Task.projectId`) and assignment (`Task.assigneeId`). Adding
more before the plans show a problem would trade real write amplification for invisible latency.

## Interpretation

- The dashboard is the slowest endpoint (p50 79 ms, p95 114 ms) because it executes seven queries in
  one transaction. It is still well below a second at this size.
- `auth/me` is the fastest (p50 19 ms): one session join with no list payload.
- The gap between p50 and p95 is mostly queueing at the client and Node's event loop under ten
  concurrent workers, not a database stall; every plan above is sub-millisecond.
- 224 req/s on this laptop is the closed-loop ceiling of this client/server pair, not the API's
  maximum. Do not use it to size production.

## Scalability: Now / Next / Later

**Now**

- Keep the measured ruler and re-run it after a change to a list or dashboard query.
- Keep list limits bounded (`limit` max 100) and keyset pagination, so response size cannot grow with
  the table.
- Keep dashboard queries scoped by workspace and `deletedAt IS NULL`; correctness and tenancy first.

**Next** (triggers, not scheduled work)

- If a workspace reaches roughly 50,000 tasks, or task-list p95 on this machine exceeds ~150 ms,
  test a composite `(projectId, deletedAt, id)` index and record the before/after plan.
- If dashboard p95 stays above ~100 ms, evaluate a partial index for live tasks
  (`WHERE "deletedAt" IS NULL`) or a precomputed count table, with the write-path cost measured.
- If ten concurrent workers saturate one Node process, measure database pool pressure before raising
  concurrency; then consider a shared session/rate-limit store for multiple API instances.

**Later** (needs evidence and operational cost)

- Multiple API instances behind the edge, a shared rate-limit/session store, read replicas, caching
  or queues. None of these are justified by a 1,020-task development dataset.
- Autocannon or a hosted load generator, if cross-machine or protocol-level numbers become necessary.
  The current script is deliberately dependency-free.

## Limits of this baseline

- Development mode (`tsx watch`) is not the compiled production image, and this machine is not the
  deployment host. Re-measure the image on the target host before quoting a production number.
- One process, one database, no TLS, no reverse proxy in the measured path. nginx adds a small,
  mostly constant overhead that this run does not include.
- The dataset is synthetic. Real workspaces have different task distributions, longer text and more
  members, which can change payload size and query plans.
- Percentiles use nearest-rank over the samples collected, not a histogram. Compare runs with the same
  duration and concurrency.
