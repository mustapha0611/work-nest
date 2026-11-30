# Phase 2: Membership API and role rules

**Status:** pending
**Depends on:** phase 1

## Goal

Members of a workspace can see who else is in it, and owners/admins can add an existing account,
change a role, remove a member, or leave. The full role matrix and the last-owner invariant are
enforced in the service layer and proven by tests.

## Files

### Create

- none (extend the phase-1 module files)

### Modify

- `backend/src/modules/workspaces/workspaces.schemas.ts`
- `backend/src/modules/workspaces/workspaces.service.ts`
- `backend/src/modules/workspaces/workspaces.controller.ts`
- `backend/src/modules/workspaces/workspaces.routes.ts`
- `backend/src/modules/workspaces/workspaces.types.ts`
- `backend/src/test/db/workspaces.db.test.ts`
- `docs/permissions.md`
- `docs/api-conventions.md`

### Do not touch

- `backend/prisma/**`, `frontend/**`, `package.json`, lockfiles, `.opencode/**`

## Requirements

### Endpoints

| Method   | Path                                           | Guard                            | Success                                        |
| -------- | ---------------------------------------------- | -------------------------------- | ---------------------------------------------- |
| `GET`    | `/api/workspaces/:workspaceId/members`         | member                           | 200 `{ data: { members: WorkspaceMember[] } }` |
| `POST`   | `/api/workspaces/:workspaceId/members`         | member (service enforces ADMIN+) | 201 `{ data: { member } }`                     |
| `PATCH`  | `/api/workspaces/:workspaceId/members/:userId` | member (service enforces)        | 200 `{ data: { member } }`                     |
| `DELETE` | `/api/workspaces/:workspaceId/members/:userId` | member (service enforces)        | 204                                            |

`WorkspaceMember = { userId, email, displayName, role, joinedAt }`, ordered by role rank
(`OWNER`, `ADMIN`, `MEMBER`) then `joinedAt` ascending.

### Bodies

- Add: `{ email: string, role?: 'MEMBER' | 'ADMIN' | 'OWNER' }`, default `MEMBER`. Email is trimmed
  and lower-cased. No password, no display name.
- Change role: `{ role: 'MEMBER' | 'ADMIN' | 'OWNER' }`.
- Both validated with zod -> `400 INVALID_REQUEST`.

### Rules (service layer)

- Grant rule runs first: `canGrantRole(actor, role)` is true when `ROLE_RANK[actor] > ROLE_RANK[role]`,
  plus the single exception that `OWNER` may grant `OWNER`. Otherwise `403 FORBIDDEN`. Checking it
  before the user lookup means a forbidden grant never reads the account table.
- Add: the account must exist and be active -> `404 USER_NOT_FOUND` (covers deactivated accounts, so
  the endpoint cannot reveal account state). Existing membership -> `409 ALREADY_MEMBER`, and the
  unique key turns a concurrent double-add into the same `409` instead of a `500`.
- Manage rule: `canManageRole(actor, targetCurrent)` is true when `ROLE_RANK[actor] >
ROLE_RANK[targetCurrent]`. Otherwise `403 FORBIDDEN`. A user may never change their own role.
- Removal: self-removal (leave) is allowed for any member. Removing somebody else requires the manage
  rule and the target must be a member -> `404 MEMBER_NOT_FOUND`.
- Last owner: removing an `OWNER` when they are the only owner -> `409 LAST_OWNER`. Demoting an owner
  is impossible in M5 because a user may not change their own role and no role outranks `OWNER`; the
  service keeps the demotion guard as defence in depth for a future ownership-transfer flow.
  Count and write inside one `$transaction`; note in a comment that this is not atomic under true
  concurrency.
- No leakage: non-member -> `404 WORKSPACE_NOT_FOUND`; member without rights -> `403 FORBIDDEN`.

### Tests

Extend `workspaces.db.test.ts`. Every matrix cell gets an allow and a deny test:

- member lists members; non-member gets 404; anonymous 401;
- admin adds a `MEMBER`; admin adding `ADMIN` or `OWNER` -> 403; owner adds `ADMIN` and `OWNER`;
- duplicate membership -> 409; unknown email -> 404; deactivated account -> 404;
- owner promotes `MEMBER` -> `ADMIN`; admin promoting -> 403; self role change -> 403;
- owner demotes `ADMIN` -> `MEMBER`; self role change (promote or demote) -> 403;
- admin removes `MEMBER`; admin removing `ADMIN` -> 403; owner removes `ADMIN`;
- last owner leaving -> 409; member leaves -> 204 and loses access (`GET` detail becomes 404);
- removing a non-member -> 404; malformed `userId` -> 400.

## Acceptance criteria

- [ ] The matrix in `docs/permissions.md` matches the code cell by cell.
- [ ] Last-owner invariant holds for remove and leave; the demotion guard exists but is unreachable
      until ownership transfer.
- [ ] Responses never include `passwordHash`, sessions or relation internals.
- [ ] No migration or dependency change; only the listed files change.

## Validation

All commands in the orchestration skill's list, plus `npm run test:db -w backend`.

## Notes for the implementer

Keep authorization in one place: the router ensures "is a member", the service functions take the
actor's role and decide "may act". Do not duplicate the matrix in the controller. Reuse the phase-1
`requireWorkspaceRole` gate instead of re-querying membership in the service where the gate already
ran.
