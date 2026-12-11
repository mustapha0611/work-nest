# Phase 2: Complete endpoint coverage

**Status:** awaiting_approval
**Depends on:** Phase 1

## Goal

Every endpoint the Express app mounts is described: workspaces, members, projects, tasks and the
dashboard, with their query parameters, bodies, status codes and error codes.

## Files

### Create

- `backend/src/openapi/paths/workspaces.ts`
- `backend/src/openapi/paths/projects.ts`
- `backend/src/openapi/paths/tasks.ts`

### Modify

- `backend/src/openapi/schemas.ts` — response schemas for workspace, member, project, task,
  dashboard, pagination and their envelopes.
- `backend/src/openapi/registry.ts` — register the phase-2 path modules.
- `backend/src/openapi/openapi.test.ts` — expected-operation list grows to the full surface.

### Do not touch

- Controllers, services, routes and Zod request schemas.
- `backend/prisma/**`.

## Requirements

- Operations covered: 2 workspace list/create, 1 get, 1 dashboard, 2 member list/add, 2 member
  patch/delete; 2 project list/create, 1 get, 1 patch, 2 archive/restore; 2 task list/create, 1 get,
  1 patch, 1 delete; plus phase 1.
- Query parameters mirror `projectListQuerySchema` and `taskListQuerySchema` exactly, including
  defaults and bounds.
- Responses mirror the real controllers: `{ data: { ... } }`, `nextCursor`, `204` for deletes and
  logout, and the shared error envelope for `400`, `401`, `403`, `404`, `409` and `429`.
- Role requirements are stated in each operation's description (`MEMBER` to read, `ADMIN`/`OWNER` to
  mutate) but the server remains the authority.
- The expected-operation test covers every method and path. A manual comparison against
  `backend/src/routes/index.ts` and the four route files is recorded in `PROGRESS.md`.

## Acceptance criteria

- [x] Every current endpoint appears exactly once with the correct method.
- [x] Query, path and body schemas match the runtime Zod schemas.
- [x] Status codes and envelopes match the controllers.
- [x] No secret, cookie value or real user data appears in examples.
- [x] The test fails if an operation is removed or duplicated.
- [x] All validation commands pass.

## Validation

```text
npm run typecheck
npm run lint
npm test
npm run build
Manual: compare the document's operation list with the route files
Manual: exercise one documented request per module through Swagger UI
```

## Notes for the implementer

- Reuse `workspaceIdParamSchema`, `projectParamsSchema`, `taskParamsSchema`,
  `projectListQuerySchema` and `taskListQuerySchema`.
- `taskListQuerySchema.assignee` is `any | me | unassigned | uuid`; represent it as a string union
  plus a UUID format where practical.
- The dashboard is a workspace read, not a project read; it does not take a project id.
