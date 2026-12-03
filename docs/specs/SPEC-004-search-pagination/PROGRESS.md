# Progress: SPEC-004

**Status legend:** `pending` · `in_progress` · `impl_done` · `validated` · `reviewed` ·
`awaiting_approval` · `approved` · `blocked`

**Cycle:** one implement → validate → review pass that ends in FAIL. Reset to `0/3` on approval and
on user-directed re-implementation. Three failed cycles → `blocked`.

## Summary

| Phase | Status    | Cycles | Last agent   | Notes                                           |
| ----- | --------- | ------ | ------------ | ----------------------------------------------- |
| 1     | validated | 0/3    | orchestrator | Search and keyset paging in both list APIs      |
| 2     | validated | 0/3    | orchestrator | Debounced search and Load more in both sections |
| 3     | validated | 0/3    | orchestrator | Docs, learning note 10 and the M8 QA guide      |

Overall: **awaiting_approval** (2026-12-03).

## Phase details

### Phase 1: Search and pagination API

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-03

#### Implementation

- Added `backend/src/lib/pagination.ts` with `paginationQuerySchema` (`q`, `cursor`, `limit`),
  `splitPage` and `cursorWhere`. Both list schemas extend it.
- `listProjects` and `listTasks` apply the scope, then filters, then search, then `id < cursor`;
  order by `id desc`; fetch `limit + 1`; return `{ projects|tasks, nextCursor }`.
- Controllers return `{ data: { projects|tasks, nextCursor } }`. No schema change or migration.
- Added 10 database tests: two-page coverage, name/title and description search, filter composition,
  workspace/project scoping, deleted-task exclusion, and invalid `q`/`limit`/`cursor`.

#### Validation

| Step                         | Result | Evidence                                                                                    |
| ---------------------------- | ------ | ------------------------------------------------------------------------------------------- |
| `npm run typecheck`          | PASS   | backend and frontend `tsc` exit 0                                                           |
| `npm run lint`               | PASS   | backend ESLint and frontend lint exit 0                                                     |
| `npm test`                   | PASS   | backend 32/32; frontend 162/162                                                             |
| `npm run test:db -w backend` | PASS   | 5 files, 134/134; first run hit the known `0xC0000409` worker crash, immediate rerun passed |
| API QA script                | PASS   | results in `docs/qa/M8-search-pagination.md`                                                |

#### Review

| Category                 | Result | Evidence                                                                |
| ------------------------ | ------ | ----------------------------------------------------------------------- |
| Correctness              | PASS   | `id + 1` split; cursor excludes the last returned id; no duplicates     |
| Security & authorization | PASS   | scope predicate first; cursor/search cannot widen it; `404` cross-scope |
| API contract             | PASS   | `nextCursor` documented; `400` for invalid `q`/`limit`/`cursor`         |
| Tests                    | PASS   | DB tests cover paging, search, filters, scope and validation            |
| Design system            | n/a    | API-only phase                                                          |
| Cross-feature impact     | PASS   | list response change propagated to every frontend service mock          |
| Maintainability          | PASS   | one shared pagination module; no duplicated cursor logic                |
| Docs / ADR               | PASS   | `api-conventions.md` and `architecture.md` updated                      |

#### SKIPs and concerns

- A `pg_trgm` index is deferred until a measured slow query; `ILIKE '%q%'` cannot use a btree index.
- No total count: the contract answers "is there a next page?", not "how many rows exist?".

### Phase 2: Search and pagination UI

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-03

#### Implementation

- `ProjectPage`/`ProjectListParams` and `TaskPage`/`TaskListParams` model the page envelope.
- Both services accept `q`, `cursor` and `limit` and return the page; an empty search is not sent as
  `q=`, which the API would reject.
- Both sections have a debounced (300 ms) search control, a `nextCursor` signal, a **Load more**
  control, and a loaded-window reload after mutations (`limit = clamp(loaded, 20, 100)`).
- Create resets filters and search; empty copy distinguishes "nothing yet" from "nothing matches".
- Specs updated for the page shape and new coverage for debounce, Load more and window reload.

#### Validation

| Step                | Result | Evidence                                 |
| ------------------- | ------ | ---------------------------------------- |
| `npm run typecheck` | PASS   | exit 0                                   |
| `npm run lint`      | PASS   | all files pass                           |
| `npm test`          | PASS   | 18 files, 162/162 (8 new frontend tests) |
| `npm run build`     | PASS   | application bundle generated, exit 0     |

#### Review

| Category                 | Result | Evidence                                                                 |
| ------------------------ | ------ | ------------------------------------------------------------------------ |
| Correctness              | PASS   | cursor resets on search/filter; append has no duplicates; window rebuild |
| Security & authorization | PASS   | client only renders; API still enforces scope and role                   |
| API contract             | PASS   | services send only present params; mocks match `{ items, nextCursor }`   |
| Tests                    | PASS   | debounce, Load more, mutation window and empty states covered            |
| Design system            | PASS   | reuses `wn-text-field`, `wn-button`; no new primitive or token           |
| Cross-feature impact     | PASS   | workspace/detail spec mocks updated for the page envelope                |
| Maintainability          | PASS   | `listFilter()`/`loadWindow()` keep both sections readable                |
| Docs / ADR               | PASS   | design-system section updated                                            |

#### SKIPs and concerns

- The loaded-window rebuild is one request capped at 100; a larger window shrinks to 100.
- Full task edit UI remains deferred from M7.

### Phase 3: Docs and QA

**Status:** validated
**Cycles:** 0/3
**Last updated:** 2026-12-03

#### Implementation

- Updated `docs/api-conventions.md`, `docs/architecture.md`, `docs/design-system.md`, the root
  `README.md`, `docs/qa/README.md` and `docs/learning/README.md`.
- Added `docs/learning/10-search-and-cursor-pagination.md` and `10-exercises.md`.
- Added `docs/qa/M8-search-pagination.md`; its API script ran and the output is recorded.

#### Validation

| Step                         | Result | Evidence                                             |
| ---------------------------- | ------ | ---------------------------------------------------- |
| `npm run format:check`       | PASS   | Prettier: all matched files use the style            |
| `npm run test:db -w backend` | PASS   | 134/134 (after one retry of the known worker crash)  |
| API QA script                | PASS   | paging, search, scope, `400`/`404`/`401` all matched |

#### Review

| Category                 | Result | Evidence                                                       |
| ------------------------ | ------ | -------------------------------------------------------------- |
| Correctness              | PASS   | docs describe verified behavior only                           |
| Security & authorization | PASS   | QA proves cross-workspace and anonymous refusals               |
| API contract             | PASS   | parameter tables and `nextCursor` match the code               |
| Tests                    | PASS   | automated and manual evidence recorded                         |
| Design system            | PASS   | search and Load more pattern documented                        |
| Cross-feature impact     | PASS   | README and QA index link the new guide                         |
| Maintainability          | PASS   | learning note explains the deferred index decision             |
| Docs / ADR               | PASS   | no ADR needed; the trade-off lives in architecture and note 10 |

#### SKIPs and concerns

- SKIP: 17 UI cases are `NOT RUN`; the user runs the browser pass after sign-off.
- SKIP: trigram index, offset mode, total counts, windows above 100 and full-text ranking.

## Validation history

| Date       | Phase | Step                   | Result        | Notes                                                              |
| ---------- | ----- | ---------------------- | ------------- | ------------------------------------------------------------------ |
| 2026-12-03 | 1     | `test:db -w backend`   | PASS          | 134/134                                                            |
| 2026-12-03 | 1-3   | API QA script          | PASS          | paging/search/scope/validation results recorded in the M8 QA guide |
| 2026-12-03 | 2     | `npm test`             | PASS          | 32 backend + 162 frontend                                          |
| 2026-12-03 | 2     | `npm run build`        | PASS          | bundle generated                                                   |
| 2026-12-03 | 3     | `npm run format:check` | PASS          | all files formatted                                                |
| 2026-12-03 | all   | `test:db -w backend`   | PASS on retry | first run crashed with `0xC0000409`; rerun 134/134                 |
