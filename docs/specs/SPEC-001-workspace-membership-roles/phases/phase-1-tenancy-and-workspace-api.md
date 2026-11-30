# Phase 1: Tenancy access layer and workspace API

**Status:** pending
**Depends on:** none

## Goal

A signed-in user can create a workspace and becomes its `OWNER` in one transaction, can list exactly
the workspaces they belong to, and can read one workspace. A reusable membership gate exists so that
workspace-scoped routes added later cannot forget the check. The permission matrix and the tenancy
decision are written down.

## Files

### Create

- `backend/src/modules/workspaces/roles.ts`
- `backend/src/modules/workspaces/roles.test.ts`
- `backend/src/modules/workspaces/slug.ts`
- `backend/src/modules/workspaces/slug.test.ts`
- `backend/src/modules/workspaces/workspace-access.ts`
- `backend/src/modules/workspaces/workspaces.schemas.ts`
- `backend/src/modules/workspaces/workspaces.types.ts`
- `backend/src/modules/workspaces/workspaces.service.ts`
- `backend/src/modules/workspaces/workspaces.controller.ts`
- `backend/src/modules/workspaces/workspaces.routes.ts`
- `backend/src/test/db/workspaces.db.test.ts`
- `docs/permissions.md`
- `docs/decisions/0008-workspace-tenancy-and-roles.md`

### Modify

- `backend/src/routes/index.ts` — mount `createWorkspacesRouter(env)` at `/workspaces`
- `backend/src/types/express.d.ts` — add `membership` to `Express.Request`
- `docs/api-conventions.md` — three endpoints, new error codes
- `docs/architecture.md` — status paragraph, tenancy section, correct the "invitations in M5" claim,
  add ADR 0008 to the decision list

### Do not touch

- `backend/prisma/schema.prisma`, `backend/prisma/migrations/**`, `backend/prisma/seed.ts`
- `frontend/**`
- `package.json`, `package-lock.json`, `compose.yaml`, `.env.example`
- `.opencode/**`

## Requirements

### Domain helpers

- `ROLE_RANK`: `OWNER` 3, `ADMIN` 2, `MEMBER` 1. `hasRoleAtLeast(role, minimum)` returns whether the
  actor's rank is at or above the minimum.
- `slugify(name)`: lowercase, collapse every run of non `[a-z0-9]` into one `-`, trim leading and
  trailing `-`, truncate to 48 characters, fall back to `workspace` when nothing is left.
- `slugCandidate(base, suffix)`: derive `base` then `base-<suffix>`; the service generates a 6-character
  lowercase hex suffix from `randomBytes(3)`. Insertion retries
  on Prisma `P2002` for the slug column, at most five attempts, then throws `HttpError(409,
'SLUG_TAKEN', ...)`.

### Access gate

`createRequireWorkspaceRole(minimum)` returns a `RequestHandler` that:

1. validates `req.params.workspaceId` as a UUID -> `400 INVALID_REQUEST` when malformed;
2. loads the caller's `Membership` with `findUnique` on the composite key;
3. no membership -> `404 WORKSPACE_NOT_FOUND` (never 403);
4. membership below `minimum` -> `403 FORBIDDEN`;
5. otherwise attaches `req.membership = { workspaceId, role }` and calls `next()`.

`req.membership` is typed in `express.d.ts`; the gate is its only writer.

### Endpoints

| Method | Path                           | Guard                  | Success                                                          |
| ------ | ------------------------------ | ---------------------- | ---------------------------------------------------------------- |
| `GET`  | `/api/workspaces`              | `requireAuth`          | 200 `{ data: { workspaces: WorkspaceSummary[] } }`, newest first |
| `POST` | `/api/workspaces`              | `requireAuth`          | 201 `{ data: { workspace: WorkspaceSummary } }`                  |
| `GET`  | `/api/workspaces/:workspaceId` | `requireAuth` + member | 200 `{ data: { workspace: WorkspaceSummary } }`                  |

`WorkspaceSummary = { id, name, slug, role, memberCount, createdAt }`. Never include
`passwordHash`, session data or raw relation objects.

- `POST` body: `{ name: string }`, trimmed, 2-80 characters -> otherwise `400 INVALID_REQUEST` with
  zod issues in `details`.
- Creation is one `$transaction`: create the workspace, then the caller's `OWNER` membership.
- `GET /api/workspaces` derives `role` and `memberCount` from the caller's own membership, so a
  caller can never see a workspace they are not in.
- Route params are validated with zod as well.

### Tests (real database, `workspaces.db.test.ts`)

Follow `backend/src/test/db/auth.db.test.ts`: real Express app through Supertest, real PostgreSQL,
per-test reset, fresh app per test, login via `request.agent` to obtain the session cookie. Cover:

- create: 201, `role === 'OWNER'`, one membership row, slug is url-safe, name trimmed;
- create: some invalid names -> 400; anonymous -> 401; no workspace or membership written;
- two workspaces with the same name get different slugs;
- list: returns only the caller's workspaces, newest first, with `role` and `memberCount`;
- list: anonymous -> 401;
- detail: member -> 200; signed-in non-member -> `404 WORKSPACE_NOT_FOUND`; anonymous -> 401;
  malformed id -> 400;
- unit tests for `roles.ts` and `slug.ts`.

### Docs

- `docs/permissions.md`: the matrix from the spec, the 404 policy, the last-owner invariant, and a
  status column marking membership management as "phase 2" until it exists.
- ADR 0008: tenancy boundary, role hierarchy, 404-vs-403, last-owner rule, concurrency limitation.
- API conventions: the three endpoints, `FORBIDDEN`, `WORKSPACE_NOT_FOUND`, `SLUG_TAKEN`.
  Only list codes that the code actually returns.
- Architecture: M5 status, tenancy/authorization section, and replace "users will join through
  workspace invitations in M5" with "members are added by an existing account's email in M5;
  invitations are deferred".

## Acceptance criteria

- [ ] All three endpoints behave as specified, including every failure path above.
- [ ] `req.membership` exists and is set only by the gate.
- [ ] No schema change, no migration, no new dependency.
- [ ] Role and slug helpers have unit tests.
- [ ] `docs/permissions.md` and ADR 0008 exist; API conventions and architecture match the code.

## Validation

All commands in the orchestration skill's list, plus `npm run test:db -w backend`.

## Notes for the implementer

Load the `backend-feature` and `auth-security-review` skills. Match `modules/auth/` exactly: factory
router taking `Env`, `safeParse` at the boundary, `HttpError`, controller returning `{ data }`, no
repository layer, services calling `getPrismaClient()`. `requireAuth` answers 401 only; this phase
introduces the first 403 path. Keep comments about _why_ (the 404 policy is not obvious) and avoid
new abstractions for their own sake.
