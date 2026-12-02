# Phase 1: Tasks API

**Status:** awaiting_approval
**Depends on:** SPEC-002 (projects, approved)

## Goal

A workspace member can list, read, create and update tasks inside a project they can already see, and
an admin or owner can soft-delete them. Every route proves membership, then project scope, before a
task handler runs.

## Files

### Create

- `backend/src/modules/projects/project-access.ts` — scoped project middleware.
- `backend/src/modules/tasks/tasks.schemas.ts`
- `backend/src/modules/tasks/tasks.types.ts`
- `backend/src/modules/tasks/tasks.service.ts`
- `backend/src/modules/tasks/tasks.controller.ts`
- `backend/src/modules/tasks/tasks.routes.ts`
- `backend/src/test/db/tasks.db.test.ts`

### Modify

- `backend/src/types/express.d.ts` — add `req.project`.
- `backend/src/routes/index.ts` — mount the tasks router under
  `/workspaces/:workspaceId/projects/:projectId/tasks`.

### Do not touch

- `backend/prisma/schema.prisma` and `backend/prisma/migrations/` — no schema change.
- The projects service and controller, except reading them for patterns.

## Requirements

- `GET /api/workspaces/:workspaceId/projects/:projectId/tasks` with optional `status`, `priority`
  and `assignee` filters.
- `POST .../tasks` — `{ title, description?, status?, priority?, dueDate?, assigneeId? }`.
- `GET .../tasks/:taskId`.
- `PATCH .../tasks/:taskId` — any subset of the create fields; `null` clears description, due date or
  assignee.
- `DELETE .../tasks/:taskId` — soft delete; requires `ADMIN` or `OWNER`.
- Non-member: `404 WORKSPACE_NOT_FOUND`. Cross-workspace project: `404 PROJECT_NOT_FOUND`.
- Cross-project task: `404 TASK_NOT_FOUND`.
- Assignee not in the workspace: `400 ASSIGNEE_NOT_MEMBER`.
- Archived project mutation: `409 PROJECT_ARCHIVED`.
- Title trimmed, 2–200 characters. Description trimmed, max 2000, empty becomes `null`.
- `dueDate` is an ISO calendar date (`YYYY-MM-DD`), stored at UTC midnight.
- List is capped at 100, ordered by `createdAt` descending, and never returns `deletedAt != null`.

## Acceptance criteria

- [x] All five endpoints respond with the documented shapes and status codes.
- [x] `MEMBER` can create and update but not delete.
- [x] A task id from another project is not readable or mutable.
- [x] A deleted task disappears from lists and reads.
- [x] An assignee outside the workspace is rejected without writing a row.
- [x] Archived-project mutations return `409 PROJECT_ARCHIVED`.
- [x] Validation rejects short/long titles, long descriptions and impossible dates.
- [x] Database tests cover success, permission, scoping, filtering and lifecycle paths.

## Validation

```text
npm run typecheck
npm run lint -w backend
npm run test:db -w backend
```

## Notes for the implementer

- Copy the module layout and error style from `backend/src/modules/projects/`.
- `requireProject` runs after `requireWorkspaceRole`; it reads `req.membership.workspaceId` and
  attaches `req.project`. Do not re-query membership.
- `TaskStatus` is `TODO | IN_PROGRESS | DONE`; `TaskPriority` is `LOW | MEDIUM | HIGH | URGENT`.
- `Task.deletedAt` is the soft-delete marker; there is no `status = DELETED`.
- Assignee validation needs the `Membership` row and the user's `deactivatedAt`.
