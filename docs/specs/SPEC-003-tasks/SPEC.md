# SPEC-003: Tasks

**Status:** Approved (2026-12-03)
**Created:** 2026-12-02
**Owner:** orchestrator

## Problem

M6 gave a workspace projects, but a project is still a label. The `Task` table has existed since the
initial schema with status, priority, due date, assignee and a soft-delete column, and nothing reads
it. M7 turns it into the second vertical slice: tasks inside a project, with the collaboration rules
that make a task tracker useful and the tenant boundaries that keep it safe.

## Scope

### In scope

- Project-scoped task API: list, create, read, update, soft delete.
- Filters: `status`, `priority`, `assignee` (`any`, `me`, `unassigned`, or a user id).
- `MEMBER` may view, create and update tasks; `ADMIN`/`OWNER` may also delete.
- Assignee must be a member of the workspace and not deactivated.
- Archived projects are read-only for tasks.
- Tasks section on the project detail page and inline status/priority changes.
- Database integration tests, frontend specs, docs and an M7 QA guide.

### Out of scope

- Comments, attachments, activity history, notifications and mentions.
- Drag-and-drop boards and custom columns.
- Full task editing UI for title/description/due date/assignee. The API supports `PATCH`; the UI
  ships create, inline status/priority and delete.
- Search and pagination UI. The list is filtered and capped at 100, like projects.
- Recurring tasks, subtasks and dependencies.

## Iron rules

1. A task is addressed through `workspaceId` + `projectId`; the project is loaded scoped before any
   task query runs.
2. Every task query filters `deletedAt: null`. Deletion is a timestamp, never a row removal.
3. An assignee id must resolve to a membership in the same workspace.
4. A task in another project or workspace is `404 TASK_NOT_FOUND`, never `403`.
5. `MEMBER` never deletes a task; the route gate and the service both agree.
6. An archived project rejects task mutations with `409 PROJECT_ARCHIVED`.
7. No Prisma migration. The `Task` model already carries every column M7 needs.

## Phases

| Phase | Goal                                                    | Files                                                                  | Status  |
| ----- | ------------------------------------------------------- | ---------------------------------------------------------------------- | ------- |
| 1     | Task API, project gate and database tests               | `backend/src/modules/tasks/`, `project-access.ts`, `tasks.db.test.ts`  | pending |
| 2     | Tasks section on the project detail page                | `frontend/src/app/core/tasks/`, `features/tasks/`, project detail page | pending |
| 3     | Docs, permissions matrix, learning note and M7 QA guide | `docs/`                                                                | pending |

## Validation

Every command in the orchestration skill's "Validation commands" list, in that order. Add
spec-specific checks below.

```text
npm run test:db -w backend   # must include tasks.db.test.ts
```

## Decisions and open questions

- Members create and update tasks; only `ADMIN`/`OWNER` delete. The brief gives members task
  creation, and destructive removal is the one action worth gating. Alternative considered: only the
  creator or assignee may edit a task. Rejected for now because small teams coordinate by editing
  each other's tasks, and the API can add an ownership rule later without a schema change.
- `DELETE` performs a soft delete (`deletedAt`). ADR 0005 forbids hard deletes, and task history must
  survive for future reporting.
- A deleted task answers `404` afterwards. It is idempotent in effect (the second call changes
  nothing), but `404` is the honest answer because the resource is gone from the API's view.
- Archived projects keep their tasks readable but reject new or changed tasks. Archiving a project
  should mean "stop work here", not "lose the history".
- Task lists default to all statuses and priorities, ordered newest first. The UI offers a filter;
  the API never returns deleted rows.
