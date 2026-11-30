# 07 — Workspaces, membership and authorization

M5 answers a question the API could not answer before: **may this user touch this row?** Up to M4,
authentication proved _who_ was calling. Workspaces introduce the second half — authorization — and
with it the first real tenant boundary in WorkNest.

This note explains the decisions behind the workspace and membership code. The authoritative
permission matrix is [permissions.md](../permissions.md); it is not repeated here.

## Authentication is not authorization

| Question                      | Owner                 | Failure                       |
| ----------------------------- | --------------------- | ----------------------------- |
| Who is calling?               | `requireAuth`         | **401** `UNAUTHENTICATED`     |
| May they read this workspace? | membership gate       | **404** `WORKSPACE_NOT_FOUND` |
| Is their role high enough?    | route gate + services | **403** `FORBIDDEN`           |

The split is deliberate. A missing session is a different problem from a valid session with no
access, so it gets a different status and a different client reaction: sign in again versus stop
trying.

## The tenant boundary is a row, not a URL

A `workspaceId` in a URL is an address. It says which workspace the caller _means_, not which one
they may read. Permission comes from one row:

```prisma
model Membership {
  workspaceId String
  userId      String
  role        Role

  @@unique([workspaceId, userId])
}
```

Every workspace-scoped route mounts `createRequireWorkspaceRole(minimum)`. The middleware validates
the id, looks up the caller's membership by that composite key, and attaches the result to the
request:

```ts
const membership = await getPrismaClient().membership.findUnique({
  where: {
    workspaceId_userId: { workspaceId: parsed.data.workspaceId, userId: req.user.id },
  },
});

if (!membership) {
  next(new HttpError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found.'));
  return;
}

req.membership = { workspaceId: membership.workspaceId, role: membership.role };
```

Three consequences matter:

- The check is structural. A new workspace route that forgets the middleware does not compile into a
  secure route by accident; mounting it is what earns workspace access.
- Handlers read `req.membership.role` instead of querying the same row again. The gate is the only
  writer of that field.
- The composite unique key makes the lookup one indexed query. There is no scan and no cache to
  invalidate.

The gate never trusts a role from the request body, a header, or a client-side store. It reads the
database on every request.

## Why non-members get 404, not 403

The intuitive answer for "you are signed in but not a member" is **403 Forbidden**. WorkNest answers
**404 Not Found** instead, identical to a workspace id that does not exist.

The reason is enumeration. If `GET /api/workspaces/<id>` returned 403 for a real workspace and 404
for a fake one, an outsider could probe ids and learn which teams exist. Returning 404 for both gives
them nothing to distinguish. The cost is an imprecise message for a legitimate user who lost access,
which is acceptable: they have no business with that workspace anyway.

**403** is therefore reserved for a caller who is already inside the tenant and whose _role_ is too
low. That caller already knows the workspace exists, so naming the refusal is safe.

This is recorded in [ADR 0008](../decisions/0008-workspace-tenancy-and-roles.md).

## The role matrix lives on the server

Roles are ranks, not a hand-maintained table at each call site:

```ts
export const ROLE_RANK: Record<Role, number> = { MEMBER: 1, ADMIN: 2, OWNER: 3 };

export function canManageMember(actor: Role, target: Role): boolean {
  return ROLE_RANK[actor] > ROLE_RANK[target];
}

export function canGrantRole(actor: Role, granted: Role): boolean {
  return ROLE_RANK[actor] > ROLE_RANK[granted] || (actor === 'OWNER' && granted === 'OWNER');
}
```

Two rules produce the whole matrix:

- **Act on somebody** only when your rank is strictly above theirs. An `ADMIN` manages `MEMBER`s but
  not another `ADMIN`; nobody outranks an `OWNER`.
- **Grant a role** only when your rank is strictly above it, with one exception: an `OWNER` may grant
  `OWNER`. Without that exception the first owner could never promote a successor.

Self-service has its own rule: any member may leave, but nobody may change their own role. Leaving is
a withdrawal of consent; changing your own role would be a privilege change that nobody audited.

The tests exercise representative cells of the full matrix in
`backend/src/test/db/workspaces.db.test.ts`, not a single happy path.

## The frontend mirrors the matrix for display only

The members panel hides controls the caller cannot use. That is UX, not security:

```ts
protected canManage(member: WorkspaceMember): boolean {
  const caller = this.callerRole();
  if (caller === null || this.isCurrentUser(member)) return false;
  return ROLE_RANK[caller] > ROLE_RANK[member.role];
}
```

The same rank numbers exist in the Angular page, but no decision depends on them. A forged request
that skips the UI reaches the route gate and the service, which apply the authoritative rules. The
client also refuses to render a one-option role select: an `ADMIN` can remove a `MEMBER` but can only
grant `MEMBER`, so a role control would be a no-op.

Role changes are optimistic: the row updates immediately, the request goes out, and a failure puts
the previous role back and shows the mapped message. The native `<select>` is driven by
`[selected]` per option, so a rollback is visible instead of leaving the refused choice on screen.

## The last-owner invariant

A workspace must always keep at least one `OWNER`. Two paths can violate that:

- **Leaving.** The sole owner removing themselves gets **409 `LAST_OWNER`**.
- **Demotion.** A sole owner demoting themselves would also leave zero owners, but self role changes
  are refused earlier with **403**. The service keeps a `409` guard anyway as defence in depth for a
  future ownership-transfer flow.

The check is count-then-write inside one transaction:

```ts
const owners = await tx.membership.count({ where: { workspaceId, role: 'OWNER' } });
if (owners === 1)
  throw new HttpError(409, 'LAST_OWNER', 'A workspace must keep at least one owner.');
await tx.membership.delete({
  where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
});
```

That is **not atomic under true concurrency**: two owners can each count two owners and each leave.
The accepted mitigation for a single-process deployment is the transaction plus the documented
limitation. A deferred constraint or a serializable transaction becomes worthwhile only if concurrent
owner management is observed. See
[ADR 0008](../decisions/0008-workspace-tenancy-and-roles.md).

Removing another owner is a separate refusal: the manage rule already answers **403**, because
nobody outranks an `OWNER`. Owners leave; they are not removed by a peer.

## Three different "not found" answers

Membership writes distinguish more cases than the read routes:

| Situation                                     | Status | Code               |
| --------------------------------------------- | ------ | ------------------ |
| No active account with that email             | 404    | `USER_NOT_FOUND`   |
| Target user has no membership in this space   | 404    | `MEMBER_NOT_FOUND` |
| Account is already a member                   | 409    | `ALREADY_MEMBER`   |
| Leaving would leave no owner                  | 409    | `LAST_OWNER`       |
| Caller's role is too low, or self role change | 403    | `FORBIDDEN`        |

On the client, `isWorkspaceNotFound` must not treat the first two as "the workspace is gone". The
error mapper checks the API **code**, not only the status:

```ts
return code !== 'USER_NOT_FOUND' && code !== 'MEMBER_NOT_FOUND';
```

Adding a member looks the email up only after the grant rule passes. An `ADMIN` who tries to grant
`ADMIN` is refused without reading the `User` table, so a forbidden request cannot probe which emails
exist. Unknown and deactivated accounts then share `404 USER_NOT_FOUND` for the same reason.

## Creating a workspace

Creation writes two rows that must agree:

```ts
const workspace = await prisma.$transaction(async (tx) => {
  const created = await tx.workspace.create({ data: { name, slug } });
  await tx.membership.create({ data: { workspaceId: created.id, userId, role: 'OWNER' } });
  return created;
});
```

A workspace without its `OWNER` would be a tenant nobody can administer, so the transaction is the
simplest correct boundary. Slugs are generated from the name; uniqueness is decided by the database,
and a collision retries with a random suffix. The retry logic and its five-attempt ceiling are
explained in [ADR 0008](../decisions/0008-workspace-tenancy-and-roles.md).

## What M5 does not do

- No registration and no invitations. A new member must already have an account; the second seed
  account exists so the flow can be tried by hand.
- No workspace rename, settings, delete or archive. The slug is set at creation.
- No project-level roles. Projects and tasks inherit the workspace role once they exist.
- No audit log. Role changes are visible only through their current state.

Those are gaps, not hidden features.

## Where to read the code

| Concern                          | File                                                          |
| -------------------------------- | ------------------------------------------------------------- |
| Tenancy gate                     | `backend/src/modules/workspaces/workspace-access.ts`          |
| Rank comparisons                 | `backend/src/modules/workspaces/roles.ts`                     |
| Workspace and member rules       | `backend/src/modules/workspaces/workspaces.service.ts`        |
| Route-level minimum roles        | `backend/src/modules/workspaces/workspaces.routes.ts`         |
| Request validation               | `backend/src/modules/workspaces/workspaces.schemas.ts`        |
| Representative integration tests | `backend/src/test/db/workspaces.db.test.ts`                   |
| Client contract and error copy   | `frontend/src/app/core/workspaces/`                           |
| Members panel and role controls  | `frontend/src/app/features/workspaces/workspace-detail-page/` |

Next: [07-exercises.md](07-exercises.md) puts these rules under your hands.
