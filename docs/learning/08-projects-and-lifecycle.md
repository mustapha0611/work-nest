# 08 — Projects: child resources and lifecycle

M6 adds the first resource that lives **inside** a workspace. The interesting part is not the CRUD;
it is keeping every query inside the tenant boundary and making "remove" mean archive rather than
delete.

## A child resource inherits its parent's security

A workspace is a tenant. A project belongs to exactly one workspace, so a project id alone is not
enough to find it safely:

```ts
// Wrong: the id is the whole query.
await prisma.project.findUnique({ where: { id: projectId } });

// Right: the id is only unique together with the approved workspace.
await prisma.project.findFirst({ where: { id: projectId, workspaceId } });
```

The first version would return a project from **any** workspace. The second cannot, because
`workspaceId` comes from `req.membership`, which the gate loaded from the caller's own membership
row. A route therefore has two independent proofs before it reaches the service: a valid session and
a membership in the workspace.

The same idea applies to writes. `prisma.project.update({ where: { id } })` only knows the primary
key, so the service reads the project **scoped first** and updates second. There is no move-project
endpoint, so the row cannot change workspace between the two statements.

## 404 for a child, too

A project in someone else's workspace answers **404 `PROJECT_NOT_FOUND`**, exactly like a project
that does not exist. A `403` would say "this project exists, but it is not yours", which lets an
outsider confirm ids across tenants. The workspace gate already made this choice for workspaces; the
project layer repeats it one level down.

`403` is still correct for a member whose **role** is too low: they know the workspace exists, and the
only missing thing is permission.

## Archive is a state, delete is an event

The project table has `status` (`ACTIVE` | `ARCHIVED`) and `archivedAt`, and no delete endpoint. That
is deliberate ([ADR 0005](../decisions/0005-no-hard-deletes.md)):

- A hard delete destroys history. When tasks arrive, an archived project can keep its tasks and
  reports; a deleted one cannot.
- Archive is reversible and idempotent. Archiving an archived project keeps the original
  `archivedAt`, so the timestamp still means "when this first left the active list". Restoring an
  active project is also a no-op.
- The status filter is a **query concept**. `all` is not a stored value; it means "do not add a
  `status` predicate". Keeping it out of the enum avoids a fake third state in the database.

## The filter narrows, it never widens

The list query is built in this order:

1. `workspaceId` from the gate — always present.
2. `status` from the validated query string — optional.
3. `take: 100` — a hard cap, not pagination.

A filter can only remove rows from the already-scoped set. It can never add another workspace's
projects, because the scope is applied first and the filter never replaces it.

## The client mirrors roles for display only

The Angular section hides the create form and archive buttons when the caller is a `MEMBER`. That is
convenience: the buttons would otherwise fail with `403`. It is **not** security. The route gate and
the service re-check the role on every request, and a hidden button is still a reachable URL if
someone calls the API directly.

## What to remember

- Scope every child query by the parent id from the membership gate, not from the request body.
- Use `findFirst({ id, workspaceId })`, not `findUnique({ id })`.
- 404 for "not in your tenant", 403 for "not enough role".
- Prefer a reversible state transition over a destructive delete.
- Idempotent transitions are easier to retry and easier to test.
- A query filter narrows an authorised set; it never grants access.
