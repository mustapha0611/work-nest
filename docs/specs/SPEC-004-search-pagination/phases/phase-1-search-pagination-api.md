# Phase 1: Search and pagination API

**Status:** awaiting_approval
**Depends on:** SPEC-002, SPEC-003 (approved)

## Goal

Both list endpoints accept `q`, `limit` and `cursor`, return `nextCursor`, and stay inside the
existing workspace/project scope.

## Files

### Create

- `backend/src/lib/pagination.ts` — shared query schema and page splitter.

### Modify

- `backend/src/modules/projects/projects.schemas.ts`
- `backend/src/modules/projects/projects.service.ts`
- `backend/src/modules/projects/projects.controller.ts`
- `backend/src/modules/tasks/tasks.schemas.ts`
- `backend/src/modules/tasks/tasks.service.ts`
- `backend/src/modules/tasks/tasks.controller.ts`
- `backend/src/test/db/projects.db.test.ts`
- `backend/src/test/db/tasks.db.test.ts`

### Do not touch

- `backend/prisma/schema.prisma` and migrations. No schema change.

## Requirements

- `GET /api/workspaces/:workspaceId/projects?status=&q=&cursor=&limit=` returns
  `{ data: { projects, nextCursor } }`.
- `GET .../tasks?status=&priority=&assignee=&q=&cursor=&limit=` returns
  `{ data: { tasks, nextCursor } }`.
- `limit` defaults to 20 and is capped at 100; `cursor` is a UUID; `q` is 1–100 characters trimmed.
- Order by `id desc`; page with `id < cursor`; fetch `limit + 1` to compute `nextCursor`.
- Project search matches `name` or `description`; task search matches `title` or `description`;
  both case-insensitive.
- Search and pagination compose with the existing filters and `deletedAt: null`.
- Invalid `limit`, `cursor` or `q` is `400 INVALID_REQUEST`.

## Acceptance criteria

- [ ] Two pages of results contain every row once, newest first.
- [ ] Search matches name/title and description, case-insensitively.
- [ ] Search and pagination never return another workspace's or project's rows.
- [ ] Deleted tasks never appear in a search or a page.
- [ ] `nextCursor` is `null` on the last page.
- [ ] Database tests cover paging, search, scoping and validation.

## Validation

```text
npm run typecheck
npm run lint -w backend
npm run test:db -w backend
```
