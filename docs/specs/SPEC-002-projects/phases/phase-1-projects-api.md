# Phase 1: Projects API

**Status:** awaiting_approval
**Depends on:** none

## Goal

A workspace member can list and read projects; an admin or owner can also create, edit, archive and
restore them. Every route runs behind the M5 membership gate, and every query is scoped to the
workspace the gate approved.

## Files

### Create

- `backend/src/modules/projects/projects.schemas.ts`
- `backend/src/modules/projects/projects.types.ts`
- `backend/src/modules/projects/projects.service.ts`
- `backend/src/modules/projects/projects.controller.ts`
- `backend/src/modules/projects/projects.routes.ts`
- `backend/src/test/db/projects.db.test.ts`

### Modify

- `backend/src/routes/index.ts` — mount the projects router under
  `/workspaces/:workspaceId/projects`.

### Do not touch

- `backend/prisma/schema.prisma` and `backend/prisma/migrations/` — no schema change.
- The workspaces module, except reading it for patterns.

## Requirements

- `GET /api/workspaces/:workspaceId/projects?status=active|archived|all` — default `active`.
- `POST /api/workspaces/:workspaceId/projects` — `{ name, description? }`.
- `GET /api/workspaces/:workspaceId/projects/:projectId`.
- `PATCH /api/workspaces/:workspaceId/projects/:projectId` — `{ name?, description? }`.
- `POST /api/workspaces/:workspaceId/projects/:projectId/archive`.
- `POST /api/workspaces/:workspaceId/projects/:projectId/restore`.
- Non-member: `404 WORKSPACE_NOT_FOUND`; `MEMBER` on a mutation: `403 FORBIDDEN`.
- Missing or cross-workspace project: `404 PROJECT_NOT_FOUND`.
- Name trimmed, 2–80 characters. Description trimmed, max 500, empty becomes `null`.
- List is capped at 100 and ordered by `createdAt` descending.

## Acceptance criteria

- [ ] All six endpoints respond with the documented shapes and status codes.
- [ ] `MEMBER` can read but cannot create, edit, archive or restore.
- [ ] A project id from another workspace is not readable or mutable.
- [ ] Archive sets `status` and `archivedAt`; restore clears `archivedAt`.
- [ ] Archive and restore are idempotent.
- [ ] Validation rejects short names, long names and over-long descriptions.
- [ ] Database tests cover success, permission and scoping paths.

## Validation

```text
npm run test:db -w backend
```

## Notes for the implementer

- Copy the module layout and error style from `backend/src/modules/workspaces/`.
- Reuse `createRequireWorkspaceRole` and `req.membership`; do not re-query membership.
- Mount the router with `Router({ mergeParams: true })` so `workspaceId` reaches the gate.
- `ProjectStatus` is `ACTIVE | ARCHIVED` in `backend/prisma/schema.prisma`.
