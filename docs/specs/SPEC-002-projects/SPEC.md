# SPEC-002: Projects

**Status:** Approved (2026-12-02)
**Created:** 2026-12-01
**Owner:** orchestrator

## Problem

M5 delivered workspaces, membership and role enforcement, but a workspace is still an empty
container. The `Project` table has existed since the initial schema with no API or UI reading it, so
teams cannot organise work. M6 turns that table into a first vertical slice: project CRUD, archival
and a read-only view for plain members, all behind the existing tenancy gate.

## Scope

### In scope

- Workspace-scoped project API: list, create, read, update, archive, restore.
- Status filter on the list endpoint (`active`, `archived`, `all`).
- Role rules: `MEMBER` views; `ADMIN`/`OWNER` create, edit, archive and restore.
- Projects section on the workspace detail page and a project detail route.
- Database integration tests, frontend specs, docs and an M6 QA guide.

### Out of scope

- Tasks, assignments, comments and attachments (M7+).
- Hard deletion of projects. Archive is the only removal.
- Pagination UI. The API caps the list and the filter is the only narrowing control.
- Drag-and-drop ordering, custom statuses, project templates.
- Any schema change. `Project` already carries every column M6 needs.

## Iron rules

1. Every project query is scoped by `workspaceId` from `req.membership`, never from the body.
2. A project in another workspace is `404 PROJECT_NOT_FOUND`, not `403`.
3. `MEMBER` never mutates a project; the route gate and the service both agree.
4. Projects are archived, never deleted.
5. No Prisma migration is created for M6; the schema is unchanged.

## Phases

| Phase | Goal                                                    | Files                                                                     | Status  |
| ----- | ------------------------------------------------------- | ------------------------------------------------------------------------- | ------- |
| 1     | Project API and database tests                          | `backend/src/modules/projects/`, `projects.db.test.ts`, route mount       | pending |
| 2     | Frontend projects section and project detail route      | `frontend/src/app/core/projects/`, `features/projects/`, workspace detail | pending |
| 3     | Docs, permissions matrix, learning note and M6 QA guide | `docs/`                                                                   | pending |

## Validation

Every command in the orchestration skill's "Validation commands" list, in that order. Add
spec-specific checks below.

```text
npm run test:db -w backend   # must include projects.db.test.ts
```

## Decisions and open questions

- Archive only; no delete endpoint. Matches ADR 0005 and keeps task history intact when M7 lands.
- The list endpoint defaults to `status=active`; archived projects are opt-in.
- The API returns at most 100 projects per request. Pagination is deferred until a real list is
  large enough to justify the UI work.
- Project detail lives at `/workspaces/:workspaceId/projects/:projectId`.
