# ADR 0008: Workspace tenancy and roles

- Status: Accepted
- Date: 2026-11-10
- Updated: 2026-11-30 (M5 complete; slug-retry note)

## Context

Until M5 the API could answer "who are you" but not "may you touch this row". `Workspace`,
`Membership` and the `Role` enum already existed in the schema, but no endpoint read them, so each
future feature (projects, tasks) would otherwise have to invent its own authorization. One missed
check in one handler would leak data across teams.

Three questions needed a decision before the first workspace route existed:

1. How does a client-supplied `workspaceId` become proof of access?
2. What does an outsider learn when they guess a workspace id?
3. How do the three roles relate to each other, especially when managing membership?

The data model is already fixed for M5: there is exactly one `Membership` row per
`(workspaceId, userId)` pair and it carries the role. This ADR records how the API uses that row; it
does not change the schema.

## Decision

### The tenant boundary is the membership lookup

Every workspace-scoped route passes through `createRequireWorkspaceRole(minimum)`, a factory that
returns a middleware. It validates the id as a UUID, loads the caller's `Membership` by the
`workspaceId_userId` composite key, and attaches `req.membership = { workspaceId, role }` before
calling `next()`. Handlers read that role instead of querying the row again.

A client-supplied `workspaceId` is an address, never a credential. The membership lookup is what
turns it into permission, and there is one gate rather than a check copied into each handler.

### Slug uniqueness is decided by the database

`slugify` turns a name into a readable candidate: lowercase, runs of non-alphanumerics collapsed to
one hyphen, at most 48 characters, with `workspace` as the fallback for a name that produces nothing.
It never checks for a collision first.

Creation tries the readable slug, then up to four retries that append six random hex characters, and
both the workspace row and the creator's `OWNER` membership are written in one transaction. A
`P2002` unique violation is treated as a slug collision. That inference is safe today because a new
workspace has no other unique column that can fail; if one is added, the error handler must narrow on
the constraint target rather than assume. Five collisions in a row return **409 `SLUG_TAKEN`** instead
of retrying forever. The five-attempt ceiling is documented but not exercised by a test.

### Non-members get 404, not 403

A signed-in caller with no membership gets **404 `WORKSPACE_NOT_FOUND`**, the same answer as a
workspace that does not exist. **403 `FORBIDDEN`** is only for a member whose rank is below the
required minimum.

The reason is enumeration: a `403` would tell an outsider that the id belongs to a real workspace,
which is exactly the signal needed to probe ids. A `404` for both cases gives them nothing to
distinguish. The cost is a deliberately imprecise error for the non-member, which is acceptable:
they have no legitimate business with that resource.

### Strict role hierarchy

`ROLE_RANK` fixes `MEMBER` 1, `ADMIN` 2, `OWNER` 3. The rules are expressed as comparisons, not as a
hand-written table:

- **Acting on somebody:** allowed when the actor's rank is strictly above the target's current rank.
- **Granting a role:** allowed when the actor's rank is strictly above the role being granted, with
  one exception: an `OWNER` may grant `OWNER`. Without that exception the first owner could never be
  replaced or joined by a co-owner.
- **Self-service:** any member may leave, but nobody may change their own role. Leaving is a
  withdrawal of consent, not a privilege escalation.

The resulting matrix is published in [permissions.md](../permissions.md). The workspace read paths
and every membership-management row are implemented, and
`backend/src/test/db/workspaces.db.test.ts` covers representative cases from each rule.

### Last-owner invariant

A workspace must always keep at least one `OWNER`. Removing or losing the last owner is refused with
**409 `LAST_OWNER`**. Demoting an owner is refused earlier, with **403 `FORBIDDEN`**, because a user
may never change their own role; the service's demotion guard that returns `409 LAST_OWNER` is
defence in depth for a future ownership-transfer flow. The service performs the count-then-write
check inside one transaction.

That check is not atomic under true concurrency: two owners can each count two owners and each leave,
leaving zero. The accepted mitigation for a single-process deployment is the transaction plus this
documented limitation. A database-level guard, such as a deferred constraint or a serializable
transaction, is a Later change justified only if concurrent owner management is observed.

### One membership table, no per-project roles yet

Authorization is evaluated at the workspace level only. Projects and tasks inherit the workspace
role; there is no project-level membership table and no per-resource permission table. This keeps
the first tenancy implementation small and gives later features a single, reusable gate.

## Alternatives considered

- **403 for non-members.** Semantically tidy — "you are not allowed" — but it confirms that the
  workspace exists and turns the detail endpoint into an enumeration oracle. Rejected in favour of
  the indistinguishable 404.
- **A per-resource permission table (`resource`, `action`, `role`).** Flexible enough for
  arbitrary policies, but it adds a table, a cache, and an interpretation layer before there is any
  evidence that workspace roles are insufficient. The role ranks live in code where they are easy to
  read and test. Revisit if a resource needs permissions that workspace roles cannot express.
- **Copying `workspaceId` onto `Task` (and other descendants).** It would allow a foreign key that
  enforces "the assignee is a member of the same workspace", but it duplicates a value that is
  already reachable through `Project`, and every copy is another column that can drift. The rule
  remains in the service layer, as noted in the architecture document.
- **Project-level roles instead of workspace roles.** More granular, but projects do not exist as an
  API yet and there is no requirement for a user to hold different roles in different projects of
  the same workspace. Adding it now would multiply the matrix and the tests for no current use.
- **Putting the membership check in each service function.** The gate would be repeated, and the
  first handler that forgot it would be a cross-tenant leak. A middleware that every
  workspace-scoped route must mount makes the check structural, not habitual.

## Consequences

- Every workspace-scoped request performs one indexed lookup on `Membership(workspaceId, userId)`.
  That is the price of resolving tenancy from data rather than from a claim in the cookie, and the
  composite unique index keeps it cheap.
- The server is the only authority. Frontend role checks are UX and may be bypassed; tests prove
  the API refuses the action directly.
- The 404 policy means some errors are deliberately less precise. Client code must treat
  `WORKSPACE_NOT_FOUND` as "missing or not yours".
- The last-owner check has a documented concurrency gap. It is acceptable while the API runs as one
  process with ordinary traffic; a database-level guard is the fix if that assumption changes.
- There is no registration and no invitation flow in M5. A new member must already have an account
  and is added by email from the members panel or the API. Pending invitations, invite tokens and
  email delivery are deferred.
- Workspace rename, slug editing, delete/archive and settings screens are deferred. The slug is
  unique and generated at creation, and retries on collision with a random suffix.
- Later workspace-scoped features must mount the same gate rather than reading `workspaceId` from a
  body or trusting a role sent by the client.
