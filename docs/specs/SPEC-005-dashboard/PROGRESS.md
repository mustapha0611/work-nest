# Progress: SPEC-005

**Status legend:** `pending` · `in_progress` · `impl_done` · `validated` · `reviewed` ·
`awaiting_approval` · `approved` · `blocked`

**Cycle:** one implement → validate → review pass that ends in FAIL. Reset to `0/3` on approval and
on user-directed re-implementation. Three failed cycles → `blocked`.

## Summary

| Phase | Status    | Cycles | Last agent   | Notes                                      |
| ----- | --------- | ------ | ------------ | ------------------------------------------ |
| 1     | validated | 0/3    | orchestrator | Dashboard endpoint and scoped aggregation  |
| 2     | validated | 0/3    | orchestrator | Dashboard section on the workspace page    |
| 3     | validated | 0/3    | orchestrator | Docs, learning note 11 and the M9 QA guide |

Overall: **awaiting_approval** (2026-12-11).

## Phase details

### Phase 1: Dashboard API

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-11

#### Implementation

- Added `DashboardProjectCounts`, `DashboardTaskCounts`, `DashboardRecentTask` and
  `WorkspaceDashboard` DTOs plus `toDashboardRecentTask`.
- `getWorkspaceDashboard` runs six indexed counts and one `findMany` in a single read transaction,
  scoped by the membership gate's `workspaceId`. Archived projects and soft-deleted tasks are excluded
  from live task data.
- `overdue` is computed as non-`DONE` with `dueDate < today UTC midnight`; a task due today is not
  overdue. Recent tasks are limited to five by `id desc`.
- Added the controller handler and `GET /:workspaceId/dashboard` behind `requireAuth` and the
  `MEMBER` gate. No schema change or migration.
- Added 9 database tests: empty workspace, counts, archived/deleted exclusions, cross-workspace
  scope, overdue boundaries, recent order/limit/assignee, `401`, `404` and `400`.

#### Validation

| Step                                | Result | Evidence                                |
| ----------------------------------- | ------ | --------------------------------------- |
| `npm run typecheck`                 | PASS   | backend and frontend `tsc` exit 0       |
| `npm run lint`                      | PASS   | backend ESLint and frontend lint exit 0 |
| `npx vitest … dashboard.db.test.ts` | PASS   | 9/9 new database tests                  |
| `npm run test:db -w backend`        | PASS   | 6 files, 143/143                        |
| API QA script                       | PASS   | results in `docs/qa/M9-dashboard.md`    |

#### Review

| Category                 | Result | Evidence                                                                   |
| ------------------------ | ------ | -------------------------------------------------------------------------- |
| Correctness              | PASS   | counts match seeded rows; today is not overdue; recent list capped at 5    |
| Security & authorization | PASS   | only the gate's workspace id is queried; non-member `404`, anonymous `401` |
| API contract             | PASS   | `{ data: { dashboard } }`; zero counts and `[]` on an empty workspace      |
| Tests                    | PASS   | DB tests cover counts, exclusions, order, scope and validation             |
| Design system            | n/a    | API-only phase                                                             |
| Cross-feature impact     | PASS   | reuses existing membership gate; no route or middleware change             |
| Maintainability          | PASS   | one `liveTasks` predicate and one DTO mapper; no duplicated filter logic   |
| Docs / ADR               | PASS   | `api-conventions.md` and `architecture.md` updated                         |

#### SKIPs and concerns

- `groupBy` was replaced with explicit counts because its generated `_count` type did not narrow
  safely in this Prisma version. Seven indexed reads are cheap at this scale; revisit with measured
  load.
- No cache or polling: the dashboard loads with the page.

### Phase 2: Dashboard UI

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-11

#### Implementation

- Added `DashboardService` and typed dashboard models in `core/dashboard/`.
- Added `DashboardSection` with two labelled stat groups, six stat cards and a five-row recent-task
  list. It owns loading, error + retry and empty states.
- Recent rows link to `/workspaces/:workspaceId/projects/:projectId`, show status and priority, and
  repeat the API's UTC overdue rule for the danger badge.
- Rendered the section between the workspace header and the members panel.
- Added 7 section tests and a `DashboardService` mock in the workspace page spec.

#### Validation

| Step                | Result | Evidence                                |
| ------------------- | ------ | --------------------------------------- |
| `npm run typecheck` | PASS   | exit 0                                  |
| `npm run lint`      | PASS   | all files pass                          |
| `npm test`          | PASS   | backend 32/32; frontend 169/169 (7 new) |
| `npm run build`     | PASS   | application bundle generated, exit 0    |

#### Review

| Category                 | Result | Evidence                                                              |
| ------------------------ | ------ | --------------------------------------------------------------------- |
| Correctness              | PASS   | one request; counts and recent rows from the same payload             |
| Security & authorization | PASS   | client only renders; API re-checks membership                         |
| API contract             | PASS   | service reads `data.dashboard`; mocks match the envelope              |
| Tests                    | PASS   | loading, data, overdue, empty, retry and refusal states covered       |
| Design system            | PASS   | reuses `wn-badge`, `wn-button` and existing tokens; no new primitive  |
| Cross-feature impact     | PASS   | workspace page spec updated; no behaviour change to projects or tasks |
| Maintainability          | PASS   | section owns its request, matching the projects/tasks pattern         |
| Docs / ADR               | PASS   | design-system section documents the composition                       |

#### SKIPs and concerns

- The UI mirrors the overdue badge rule; the server remains the source of truth for the count.
- No live refresh: another member's change appears after a page reload.

### Phase 3: Docs and QA

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-11

#### Implementation

- Updated `docs/api-conventions.md`, `docs/architecture.md`, `docs/design-system.md`, the root
  `README.md`, `docs/qa/README.md` and `docs/learning/README.md`.
- Added `docs/learning/11-dashboard-aggregation.md` and `11-exercises.md`.
- Added `docs/qa/M9-dashboard.md`; its API script ran and the output is recorded.

#### Validation

| Step                         | Result | Evidence                                                      |
| ---------------------------- | ------ | ------------------------------------------------------------- |
| `npm run format:check`       | PASS   | Prettier: all matched files use the style                     |
| `npm run test:db -w backend` | PASS   | 6 files, 143/143                                              |
| API QA script                | PASS   | counts, overdue, order, exclusions, `401`/`404`/`400` matched |

#### Review

| Category                 | Result | Evidence                                                       |
| ------------------------ | ------ | -------------------------------------------------------------- |
| Correctness              | PASS   | docs describe verified behavior only                           |
| Security & authorization | PASS   | QA proves anonymous, non-member and malformed-id refusals      |
| API contract             | PASS   | response shape, exclusions and status codes match the code     |
| Tests                    | PASS   | automated and manual evidence recorded                         |
| Design system            | PASS   | stat-card and recent-task composition documented               |
| Cross-feature impact     | PASS   | README and both indexes link the new documents                 |
| Maintainability          | PASS   | learning note explains the explicit-count and no-cache choices |
| Docs / ADR               | PASS   | no ADR needed; the trade-off lives in architecture and note 11 |

#### SKIPs and concerns

- SKIP: 18 UI cases are `NOT RUN`; the user runs the browser pass after sign-off.
- SKIP: separate route, charts, polling, caching and per-member workload.

## Validation history

| Date       | Phase | Step                   | Result | Notes                                               |
| ---------- | ----- | ---------------------- | ------ | --------------------------------------------------- |
| 2026-12-11 | 1     | `dashboard.db.test.ts` | PASS   | 9/9 new database tests                              |
| 2026-12-11 | 1-3   | API QA script          | PASS   | counts/overdue/order/scope/refusals in the M9 guide |
| 2026-12-11 | 2     | `npm test`             | PASS   | 32 backend + 169 frontend                           |
| 2026-12-11 | 2     | `npm run build`        | PASS   | bundle generated                                    |
| 2026-12-11 | 3     | `npm run format:check` | PASS   | all files formatted                                 |
| 2026-12-11 | all   | `test:db -w backend`   | PASS   | 6 files, 143/143                                    |
