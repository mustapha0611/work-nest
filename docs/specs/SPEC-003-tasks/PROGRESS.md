# Progress: SPEC-003

**Status legend:** `pending` · `in_progress` · `impl_done` · `validated` · `reviewed` ·
`awaiting_approval` · `approved` · `blocked`

**Cycle:** one implement → validate → review pass that ends in FAIL. Reset to `0/3` on approval and
on user-directed re-implementation. Three failed cycles → `blocked`.

## Summary

| Phase | Status            | Cycles | Last agent   | Notes                                                 |
| ----- | ----------------- | ------ | ------------ | ----------------------------------------------------- |
| 1     | awaiting_approval | 0/3    | orchestrator | Task API + 30 DB tests; DB suite 124/124              |
| 2     | awaiting_approval | 0/3    | orchestrator | Tasks section + inline updates; 154 frontend tests    |
| 3     | awaiting_approval | 0/3    | orchestrator | Docs, learning note 09, QA guide; API script executed |

## Phase details

### Phase 1: Tasks API

**Status:** awaiting_approval
**Cycles:** 0/3
**Last updated:** 2026-12-02

#### Implementation

- `backend/src/modules/projects/project-access.ts` — `createRequireProject` loads the project with
  `id` **and** `req.membership.workspaceId`, attaches `req.project = { id, workspaceId, status }`,
  and answers `404 PROJECT_NOT_FOUND` for a foreign project.
- `backend/src/modules/tasks/` — schemas, DTO mapper, service, controller and router. The route chain
  is session → membership → scoped project → handler; `DELETE` adds `ADMIN`.
- `tasks.service.ts` — scoped list/detail/update/delete, `deletedAt: null` on every read, filters for
  status, priority and assignee, assignee membership + active-account check, and an archived-project
  guard on mutations.
- `backend/src/types/express.d.ts` — added `req.project`.
- `backend/src/routes/index.ts` — mounted the tasks router under
  `/workspaces/:workspaceId/projects/:projectId/tasks`.
- `backend/src/test/db/tasks.db.test.ts` — 30 tests covering roles, scoping, filters, validation,
  assignee rules, archived projects and the soft-delete lifecycle.
- No Prisma schema or migration change; the `Task` model already had every column and index.

#### Validation

| Step                         | Result | Evidence                                                |
| ---------------------------- | ------ | ------------------------------------------------------- |
| `npm run typecheck`          | PASS   | exit 0, backend `tsc --noEmit`                          |
| `npm run lint -w backend`    | PASS   | exit 0 after narrowing `TaskAssigneeFilter` to `string` |
| `npm run test:db -w backend` | PASS   | 5 files, 124 tests (30 new in `tasks.db.test.ts`)       |

#### Review

| Category                 | Result | Evidence                                                                                        |
| ------------------------ | ------ | ----------------------------------------------------------------------------------------------- |
| Correctness              | PASS   | Scoped read before every write; deleted rows filtered on all reads; archived guard on mutations |
| Security & authorization | PASS   | Membership + project scope before handlers; `ADMIN` gate on delete; assignee cross-tenant check |
| API contract             | PASS   | Envelope, status codes and error codes match `docs/api-conventions.md`                          |
| Tests                    | PASS   | Success, validation, 401/403/404/409 and cross-tenant paths covered                             |
| Design system            | N/A    | Backend only                                                                                    |
| Cross-feature impact     | PASS   | Projects and workspace tests still pass; no schema change                                       |
| Maintainability          | PASS   | Module mirrors projects; shared `TASK_INCLUDE`; no new dependency                               |
| Docs / ADR               | PASS   | API conventions, permissions and architecture updated; no ADR needed (ADR 0005 applies)         |

#### SKIPs and concerns

- Pagination is deferred; the list is capped at 100 like projects. Documented in SPEC-003.
- Task-level edit ownership (creator/assignee only) is deferred; every member may update.

### Phase 2: Tasks UI

**Status:** awaiting_approval
**Cycles:** 0/3
**Last updated:** 2026-12-02

#### Implementation

- `frontend/src/app/core/tasks/` — models, error mapping and `TaskService`, with specs.
- `frontend/src/app/features/tasks/task-list-section/` — filters, create form, task cards, inline
  status/priority selects, admin delete with inline confirmation, archived read-only state, loading,
  empty and error states.
- `project-detail-page` now loads the project and the caller's workspace role with `forkJoin` and
  hosts the tasks section.
- `hasWorkspaceRoleAtLeast` extracted into `workspace.models.ts` and reused by the project list.
- `TextFieldType` gained `'date'`; no new primitive or dependency.

#### Validation

| Step                | Result | Evidence                            |
| ------------------- | ------ | ----------------------------------- |
| `npm run typecheck` | PASS   | exit 0, both workspaces             |
| `npm run lint`      | PASS   | exit 0, ESLint + `ng lint`          |
| `npm test`          | PASS   | backend 32, frontend 154 (18 files) |
| `npm run build`     | PASS   | frontend bundle generated           |

#### Review

| Category                 | Result | Evidence                                                                     |
| ------------------------ | ------ | ---------------------------------------------------------------------------- |
| Correctness              | PASS   | Create resets filters; inline changes reload so filtered rows stay accurate  |
| Security & authorization | PASS   | Role/status only hide controls; the API re-checks every action               |
| API contract             | PASS   | `TaskService` sends the documented query and body shapes                     |
| Tests                    | PASS   | Service, section and page specs cover success, member/admin and error states |
| Design system            | PASS   | Reuses button, badge, text-field, select-field and semantic tokens           |
| Cross-feature impact     | PASS   | Project list helper refactor is behaviour-preserving; project specs pass     |
| Maintainability          | PASS   | Feature folder + core service; no HTTP in the component beyond the service   |
| Docs / ADR               | PASS   | Design-system tasks pattern added; no ADR needed                             |

#### SKIPs and concerns

- Full task editing UI (title, description, due date, assignee) is deferred; `PATCH` exists and the
  QA guide covers it through the API.
- Pagination, search and drag-and-drop boards are deferred.

### Phase 3: Docs and QA

**Status:** awaiting_approval
**Cycles:** 0/3
**Last updated:** 2026-12-02

#### Implementation

- `docs/permissions.md` — task matrix and rules.
- `docs/api-conventions.md` — five task endpoints, filters and the three new error codes.
- `docs/architecture.md` — M7 status, tasks section, structure lines and the assignee note.
- `docs/design-system.md` — M7 status, tasks pattern, `date` input type.
- `docs/learning/09-tasks-and-soft-delete.md` and `09-exercises.md`; index updated.
- `README.md` — status, usage, structure and roadmap.
- `docs/qa/M7-tasks.md` — setup, 21 UI cases, API script, accessibility, cleanup and evidence log.

#### Validation

| Step                         | Result | Evidence                      |
| ---------------------------- | ------ | ----------------------------- |
| `npm run typecheck`          | PASS   | exit 0                        |
| `npm run lint`               | PASS   | exit 0                        |
| `npm test`                   | PASS   | backend 32, frontend 154      |
| `npm run build`              | PASS   | exit 0                        |
| `npm run format:check`       | PASS   | exit 0 after `npm run format` |
| `npm run test:db -w backend` | PASS   | 5 files, 124 tests            |

#### Review

| Category                 | Result | Evidence                                                                |
| ------------------------ | ------ | ----------------------------------------------------------------------- |
| Correctness              | PASS   | Docs match implemented behaviour and the executed API script            |
| Security & authorization | PASS   | Permission matrix states server enforcement and the 404/403 split       |
| API contract             | PASS   | Endpoints, filters and error codes match the router and service         |
| Tests                    | PASS   | QA API script recorded; UI cases stay `NOT RUN` until a human runs them |
| Design system            | PASS   | Tasks pattern documents the components actually used                    |
| Cross-feature impact     | PASS   | README and learning index link the new note and QA guide                |
| Maintainability          | PASS   | One learning note + exercises; QA follows the shared template           |
| Docs / ADR               | PASS   | ADR 0005 already covers soft delete; no new decision required           |

#### SKIPs and concerns

- 21 UI cases are `NOT RUN`; they need a human browser pass after sign-off.
- Full task edit UI, pagination, search and concurrency checks are documented deferrals.

## Validation history

| Date       | Phase | Step                         | Result | Notes                                       |
| ---------- | ----- | ---------------------------- | ------ | ------------------------------------------- |
| 2026-12-02 | 1     | `npm run test:db -w backend` | PASS   | 124/124; 30 task tests                      |
| 2026-12-02 | 2     | `npm test`                   | PASS   | backend 32, frontend 154                    |
| 2026-12-02 | 3     | full validation              | PASS   | typecheck, lint, test, build, format, DB    |
| 2026-12-02 | 3     | M7 QA API script             | PASS   | `200/201/403/404/404/400/400/401`; `409` x3 |
