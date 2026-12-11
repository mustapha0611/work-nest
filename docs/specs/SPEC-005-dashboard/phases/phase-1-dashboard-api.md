# Phase 1: Dashboard API

**Status:** awaiting_approval
**Depends on:** SPEC-002 (workspace tenancy), SPEC-003 (projects/tasks)

## Goal

One read-only endpoint returns the counts and recent tasks a workspace member needs, scoped by the
membership gate and excluding archived projects and deleted tasks.

## Files

### Create

- `backend/src/test/db/dashboard.db.test.ts`

### Modify

- `backend/src/modules/workspaces/workspaces.types.ts`
- `backend/src/modules/workspaces/workspaces.service.ts`
- `backend/src/modules/workspaces/workspaces.controller.ts`
- `backend/src/modules/workspaces/workspaces.routes.ts`

### Do not touch

- `backend/prisma/schema.prisma` and migrations. No schema change.
- Project and task services. Dashboard aggregation is a workspace read.

## Requirements

- `GET /api/workspaces/:workspaceId/dashboard` returns:

  ```json
  {
    "data": {
      "dashboard": {
        "projectCounts": { "active": 2, "archived": 1 },
        "taskCounts": { "todo": 4, "inProgress": 1, "done": 3, "overdue": 1 },
        "recentTasks": [
          {
            "id": "...",
            "projectId": "...",
            "projectName": "Website",
            "title": "Write the brief",
            "status": "TODO",
            "priority": "HIGH",
            "dueDate": "2026-12-10",
            "assignee": { "id": "...", "displayName": "Sam" },
            "createdAt": "2026-12-11T09:00:00.000Z"
          }
        ]
      }
    }
  }
  ```

- The route runs after `requireAuth` and the `MEMBER` membership gate.
- Project counts include every project in the workspace, grouped by status.
- Task counts and recent tasks only consider `deletedAt: null` tasks whose project is `ACTIVE` and in
  the same workspace.
- `overdue` counts non-`DONE` tasks with `dueDate` before today's UTC midnight.
- Recent tasks are limited to five, ordered by `id desc`.
- Empty workspaces return zero counts and an empty `recentTasks` array, not a 404.
- A non-member gets `404 WORKSPACE_NOT_FOUND`, an anonymous request `401 UNAUTHENTICATED`, and a
  malformed id `400 INVALID_REQUEST`.

## Acceptance criteria

- [ ] Counts match seeded rows and exclude another workspace's rows.
- [ ] Archived projects' tasks and soft-deleted tasks are absent from task counts and recent tasks.
- [ ] `overdue` ignores `DONE` tasks, today's due date, future dates and deleted tasks.
- [ ] Recent tasks are newest first and never more than five.
- [ ] The response leaks no password hashes, sessions or internal columns.
- [ ] Database tests cover counts, exclusions, order, scope and the three refusal cases.

## Validation

```text
npm run typecheck
npm run lint -w backend
npm run test:db -w backend
```
