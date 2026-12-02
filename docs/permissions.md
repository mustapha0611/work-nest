# Workspace Permissions

Workspace access is decided on the server from the caller's `Membership` row. The client may hide
controls, but the API is the authority: a workspace-scoped handler only runs after the request has
passed the membership gate described in [ADR 0008](decisions/0008-workspace-tenancy-and-roles.md).

**Status:** implemented. Every row below is enforced by the workspace, membership and project API;
`backend/src/test/db/workspaces.db.test.ts` and `backend/src/test/db/projects.db.test.ts` cover
representative cases from each rule rather than every cell.

Role ranks: `MEMBER` 1, `ADMIN` 2, `OWNER` 3. ✅ allowed; ❌ refused with `403 FORBIDDEN`.

| Action                                 | MEMBER | ADMIN | OWNER |
| -------------------------------------- | ------ | ----- | ----- |
| View the workspace and its member list | ✅     | ✅    | ✅    |
| Add a `MEMBER`                         | ❌     | ✅    | ✅    |
| Add an `ADMIN`                         | ❌     | ❌    | ✅    |
| Add an `OWNER`                         | ❌     | ❌    | ✅    |
| Promote a `MEMBER` to `ADMIN`          | ❌     | ❌    | ✅    |
| Promote a `MEMBER` straight to `OWNER` | ❌     | ❌    | ✅    |
| Demote an `ADMIN` to `MEMBER`          | ❌     | ❌    | ✅    |
| Remove a `MEMBER`                      | ❌     | ✅    | ✅    |
| Remove an `ADMIN`                      | ❌     | ❌    | ✅    |
| Remove another `OWNER`                 | ❌     | ❌    | ❌    |
| Leave the workspace (self-removal)     | ✅     | ✅    | ✅\*  |
| Change their own role                  | ❌     | ❌    | ❌    |

\* The last `OWNER` cannot leave; see the last-owner rule below.

**The rule in one sentence:** act on roles ranked below yours; grant roles ranked below yours,
except that an `OWNER` may grant `OWNER`.

In other words, an `ADMIN` may add and remove `MEMBER`s but cannot create a peer or touch another
`ADMIN`; role changes that grant `ADMIN` or `OWNER` are reserved for `OWNER`s; and nobody may change
their own role.

## Membership errors

Adding a member requires an existing, active account. An unknown email and a deactivated account
both answer **404 `USER_NOT_FOUND`**, so the endpoint cannot reveal whether an address belongs to a
disabled account. An account can join a workspace once: a second add answers **409
`ALREADY_MEMBER`**. A `:userId` with no membership in the workspace answers **404
`MEMBER_NOT_FOUND`**.

## Non-members

A signed-in user who is not a member of the workspace gets **404 `WORKSPACE_NOT_FOUND`**, never
`403`, for every workspace-scoped resource. A `403` would confirm that the workspace exists and that
the caller merely lacks access, which turns ids into something an outsider can probe. `403 FORBIDDEN`
is reserved for a member whose role is too low for the action.

A missing, unknown or expired session is **401 `UNAUTHENTICATED`** before any membership lookup.

## Last owner

A workspace always keeps at least one `OWNER`. **The sole owner cannot leave**, and the API answers
**409 `LAST_OWNER`**. Removing an owner is a different path: nobody outranks an `OWNER`, so the
manage rule refuses it with **403 `FORBIDDEN`** — owners leave instead of being removed by a peer.
Demotion returns **403** as well, because a user may never change their own role; the service's
demotion guard that returns `409 LAST_OWNER` is defence in depth for a future ownership-transfer
flow. The check counts owners and then writes inside one transaction, which is not atomic under
true concurrency; the limitation and its remedy are recorded in ADR 0008. When a workspace has more
than one owner, one may leave, and the remaining owner is then protected by the same rule.

## Projects

Projects are workspace-scoped child resources, so they reuse the same membership gate and the same
404-versus-403 split. The caller's role is loaded from `Membership` on every request; the client
never sends a role.

| Action                            | MEMBER | ADMIN | OWNER |
| --------------------------------- | ------ | ----- | ----- |
| View projects and project detail  | ✅     | ✅    | ✅    |
| Create a project                  | ❌     | ✅    | ✅    |
| Edit a project's name/description | ❌     | ✅    | ✅    |
| Archive a project                 | ❌     | ✅    | ✅    |
| Restore an archived project       | ❌     | ✅    | ✅    |
| Delete a project                  | ❌     | ❌    | ❌    |

- A project id that belongs to another workspace answers **404 `PROJECT_NOT_FOUND`**, exactly like an
  id that does not exist, so project ids cannot be probed across tenants.
- Projects are archived, never deleted ([ADR 0005](decisions/0005-no-hard-deletes.md)). Archiving and
  restoring are idempotent.
- The `status` filter (`active`, `archived`, `all`) narrows a list; it never widens access. The
  workspace scope is applied before the filter.

## Tasks

Tasks sit inside a project, so they inherit both gates: the workspace membership and the project's
workspace scope. The route chain is session → membership → scoped project → task, and each step
narrows what the next may read or write.

| Action                                                                 | MEMBER | ADMIN | OWNER |
| ---------------------------------------------------------------------- | ------ | ----- | ----- |
| View tasks and task detail                                             | ✅     | ✅    | ✅    |
| Create a task                                                          | ✅     | ✅    | ✅    |
| Edit a task (title, description, status, priority, due date, assignee) | ✅     | ✅    | ✅    |
| Delete a task (soft delete)                                            | ❌     | ✅    | ✅    |
| Assign a task                                                          | ✅     | ✅    | ✅    |

- Members collaborate on tasks, so they may create and update any task in a project they can see.
  Only deletion needs `ADMIN` or `OWNER`; the API answers **403 `FORBIDDEN`** otherwise.
- An assignee must be a member of the same workspace and must not be deactivated. Otherwise the API
  answers **400 `ASSIGNEE_NOT_MEMBER`**, so a task can never point at another tenant's user.
- A task from another project answers **404 `TASK_NOT_FOUND`**, and a project from another workspace
  answers **404 `PROJECT_NOT_FOUND`**. Neither code confirms that the id exists elsewhere.
- Deleting stamps `deletedAt`; the row stays for history. Every read filters it out, so a deleted
  task answers `404` and never appears in a list.
- An archived project keeps its tasks readable but rejects create, update and delete with
  **409 `PROJECT_ARCHIVED`**. Restore the project first.
