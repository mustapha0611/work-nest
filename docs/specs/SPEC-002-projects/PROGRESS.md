# Progress: SPEC-002

**Status legend:** `pending` · `in_progress` · `impl_done` · `validated` · `reviewed` ·
`awaiting_approval` · `approved` · `blocked`

**Cycle:** one implement → validate → review pass that ends in FAIL. Reset to `0/3` on approval and
on user-directed re-implementation. Three failed cycles → `blocked`.

## Summary

| Phase | Status            | Cycles | Last agent   | Notes                                                 |
| ----- | ----------------- | ------ | ------------ | ----------------------------------------------------- |
| 1     | awaiting_approval | 0/3    | orchestrator | Project API + 25 DB tests; 94/94 DB suite             |
| 2     | awaiting_approval | 0/3    | orchestrator | Projects section + detail route; 131 frontend tests   |
| 3     | awaiting_approval | 0/3    | orchestrator | Docs, learning note 08, QA guide; API script executed |

## Phase details

### Phase 1: Projects API

**Status:** awaiting_approval
**Cycles:** 0/3
**Last updated:** 2026-12-01

#### Implementation

- `projects.schemas.ts`: list filter, create, patch (at-least-one-field) and id params.
- `projects.types.ts`: `ProjectSummary` mapper; dates serialised at the boundary.
- `projects.service.ts`: scoped list/create/read/update/archive/restore, 100-row cap, idempotent
  lifecycle transitions.
- `projects.controller.ts` + `projects.routes.ts`: `MEMBER` reads, `ADMIN` mutates, gate reused.
- `routes/index.ts`: router mounted at `/workspaces/:workspaceId/projects` with `mergeParams`.
- `projects.db.test.ts`: 25 tests covering roles, scoping, validation and lifecycle.

#### Validation

| Step                         | Result | Evidence                                         |
| ---------------------------- | ------ | ------------------------------------------------ |
| `npm run typecheck`          | PASS   | exit 0                                           |
| `npm run lint`               | PASS   | "All files pass linting."; exit 0                |
| `npm test`                   | PASS   | backend 32 tests; frontend 131 tests; exit 0     |
| `npm run build`              | PASS   | `ng build`; project-detail chunk emitted; exit 0 |
| `npm run format:check`       | PASS   | "All matched files use Prettier code style!"     |
| `npm run test:db -w backend` | PASS   | 4 files / 94 tests (69 M5 + 25 M6); exit 0       |

#### Review

| Category                 | Result | Evidence                                                            |
| ------------------------ | ------ | ------------------------------------------------------------------- |
| Correctness              | PASS   | lifecycle, idempotency and filter covered by DB tests               |
| Security & authorization | PASS   | gate reused; cross-workspace ids return 404; `MEMBER` mutations 403 |
| API contract             | PASS   | statuses and codes match `docs/api-conventions.md`                  |
| Tests                    | PASS   | 25 new DB tests; frontend service/section/detail specs              |
| Design system            | PASS   | existing primitives reused; no new dependency                       |
| Cross-feature impact     | PASS   | workspace detail spec updated for the new child component           |
| Maintainability          | PASS   | module mirrors `workspaces/`; explicit DTOs and scoped helpers      |
| Docs / ADR               | PASS   | permissions, API, architecture and learning updated; no ADR needed  |

#### SKIPs and concerns

- SKIP: pagination. The API caps at 100; a cursor waits for evidence of larger lists.
- CONCERN (backlog): the `requireMembership` helper is duplicated in the workspaces and projects
  controllers. It is three lines; extracting it becomes worthwhile with a third module.

### Phase 2: Projects UI

**Status:** awaiting_approval
**Cycles:** 0/3
**Last updated:** 2026-12-01

#### Implementation

- `core/projects/`: models, error mapping and HTTP service.
- `features/projects/project-list-section/`: filter, create form, cards, archive/restore.
- `features/projects/project-detail-page/`: read-only detail with dates and 404 state.
- Workspace detail page renders the section; the project route is guarded.

#### Validation

| Step                | Result | Evidence                                  |
| ------------------- | ------ | ----------------------------------------- |
| `npm run typecheck` | PASS   | exit 0                                    |
| `npm run lint`      | PASS   | "All files pass linting."; exit 0         |
| `npm test`          | PASS   | 16 files / 131 tests; exit 0              |
| `npm run build`     | PASS   | project-detail-page chunk emitted; exit 0 |

#### Review

| Category                 | Result | Evidence                                                         |
| ------------------------ | ------ | ---------------------------------------------------------------- |
| Correctness              | PASS   | filter, create, archive/restore and detail states covered        |
| Security & authorization | PASS   | member controls hidden; API remains authoritative                |
| API contract             | PASS   | service URLs and envelopes match the routes                      |
| Tests                    | PASS   | service, section and detail specs; workspace detail spec updated |
| Design system            | PASS   | `button`, `badge`, `text-field`, `select-field` reused           |
| Cross-feature impact     | PASS   | workspace page imports the child; routes unchanged otherwise     |
| Maintainability          | PASS   | feature-first folders; section owns its requests                 |
| Docs / ADR               | PASS   | design-system note added                                         |

#### SKIPs and concerns

- SKIP: editing an existing project in the UI. The API supports `PATCH`; the M6 UI focuses on
  create/archive/restore. Edit controls are a small follow-up.
- CONCERN: `ProjectListSection` reloads the list after each mutation instead of patching local state.
  That is intentional for correctness and cheap at the current size.

### Phase 3: Docs and QA

**Status:** awaiting_approval
**Cycles:** 0/3
**Last updated:** 2026-12-01

#### Implementation

- `docs/permissions.md`, `docs/api-conventions.md`, `docs/architecture.md`,
  `docs/design-system.md`, `README.md`.
- `docs/learning/08-projects-and-lifecycle.md` and `08-exercises.md`.
- `docs/qa/M6-projects.md` with 22 UI cases and an executable API script.
- Spec, phases and checklists for SPEC-002.

#### Validation

| Step                         | Result | Evidence                                               |
| ---------------------------- | ------ | ------------------------------------------------------ |
| `npm run format:check`       | PASS   | "All matched files use Prettier code style!"           |
| `npm run test:db -w backend` | PASS   | 94/94                                                  |
| QA API script                | PASS   | `200/403/404/404/400/401`; idempotent archive; restore |
| Manual UI pass               | SKIP   | delegated to the user; 22 cases remain `NOT RUN`       |

#### Review

| Category                 | Result | Evidence                                                    |
| ------------------------ | ------ | ----------------------------------------------------------- |
| Correctness              | PASS   | docs match the implemented routes and codes                 |
| Security & authorization | PASS   | matrix and 404/403 rules documented                         |
| API contract             | PASS   | endpoints and `PROJECT_NOT_FOUND` added                     |
| Tests                    | PASS   | automated suites unchanged and green                        |
| Design system            | PASS   | projects composition documented                             |
| Cross-feature impact     | PASS   | README and learning index updated                           |
| Maintainability          | PASS   | QA guide is executable and has an evidence log              |
| Docs / ADR               | PASS   | no ADR required; ADR 0005 already covers archive-not-delete |

#### SKIPs and concerns

- SKIP (accepted): manual browser pass delegated to the user. The API half of the QA guide was
  executed and passed; 22 UI cases stay `NOT RUN` until a human runs them.
- SKIP: pagination and concurrent archive/restore, as recorded in the QA guide.

## Validation history

| Date       | Phase | Step                         | Result | Notes                                               |
| ---------- | ----- | ---------------------------- | ------ | --------------------------------------------------- |
| 2026-12-01 | 1     | `npm run test:db -w backend` | FAIL   | 4 tests used 1-char workspace names; fixed to 2+    |
| 2026-12-01 | 1     | `npm run typecheck`          | FAIL   | `exactOptionalPropertyTypes` on the patch input     |
| 2026-12-01 | 1     | full backend suite           | PASS   | 94/94 DB tests                                      |
| 2026-12-01 | 2     | `npm test`                   | FAIL   | 4 specs: host id selector and over-broad assertions |
| 2026-12-01 | 2     | `npm test`                   | PASS   | 131/131                                             |
| 2026-12-01 | 3     | QA API script                | PASS   | all codes matched; test data cleaned up             |
| 2026-12-01 | 1-3   | full validation              | PASS   | typecheck, lint, test, build, format, DB            |
