# 09 — Tasks: two-level scope and soft delete

M7 adds the second child resource. A project lives inside a workspace; a task lives inside a project.
Each level inherits the security of the one above it, so the interesting questions are "which ids are
trusted at this point?" and "what does delete mean when history matters?".

## Two levels of scope, two gates

A task id alone is never enough. It is unique, but uniqueness is not permission: the same task id is
still owned by exactly one project, and that project by exactly one workspace. The route proves the
chain before a task handler runs:

```ts
router.get(
  '/',
  requireAuth, // who are you? (401)
  requireMember, // are you in this workspace? (404 WORKSPACE_NOT_FOUND)
  requireProject, // is this project in that workspace? (404 PROJECT_NOT_FOUND)
  controller.list, // now a task query may use project.id
);
```

`requireProject` is a small middleware, not a service call inside every handler. It loads the project
with **both** ids and attaches the approved row:

```ts
const project = await prisma.project.findFirst({
  where: { id: parsed.data.projectId, workspaceId: req.membership.workspaceId },
  select: { id: true, workspaceId: true, status: true },
});
```

`workspaceId` comes from `req.membership`, which the workspace gate loaded from the caller's own
membership row. It never comes from the URL or the body. That is what makes a project in another
workspace indistinguishable from one that does not exist.

The middleware also attaches `status`, so a mutation can refuse an archived project without a second
query. The `Request` type augmentation makes `req.project` a type error to read on a route that did
not mount the gate — the same trick `req.membership` already uses.

## 404 all the way down

Three different missing things produce three different codes, and none of them is `403`:

| Situation                                | Response                  |
| ---------------------------------------- | ------------------------- |
| Not a member of the workspace            | `404 WORKSPACE_NOT_FOUND` |
| Project exists, but in another workspace | `404 PROJECT_NOT_FOUND`   |
| Task exists, but in another project      | `404 TASK_NOT_FOUND`      |
| Member, but role too low to delete       | `403 FORBIDDEN`           |

The pattern is consistent: **404 for "not in your scope", 403 for "in your scope, not enough role"**.
A `403` on a cross-tenant id would confirm the id exists, which is exactly what an attacker wants.

The task service repeats the scope in its own queries rather than trusting a caller:

```ts
const task = await prisma.task.findFirst({
  where: { id: taskId, projectId, deletedAt: null },
});
```

`update` and `delete` read this scoped row **before** writing. `prisma.task.update({ where: { id } })`
only knows the primary key, so a read-then-write keeps a foreign task id from ever reaching a write.

## Delete is a timestamp

The `Task` table has a `deletedAt` column and no hard-delete path
([ADR 0005](../decisions/0005-no-hard-deletes.md)). Deleting stamps the column:

```ts
await prisma.task.update({ where: { id: taskId }, data: { deletedAt: new Date() } });
```

Two rules follow, and both are easy to regress:

1. **Every read filters `deletedAt: null`.** List, detail, update and delete all include it. Forget it
   in one place and deleted tasks reappear there only.
2. **A second delete is `404`.** The row still exists, but from the API's point of view the task is
   gone. Answering `200` again would claim a state change that did not happen.

Why keep the row? Reports, audit trails and "what happened last month" all need history. A hard
delete cannot be undone, and a cascade from a deleted project would erase the record silently. The
cost is that every query must remember the filter, which is why the schema comment and the tests
both call it out.

## An assignee is an authorization decision

`assigneeId` looks like a foreign key, but accepting any user id would let a member reference a user
in another tenant. The service checks the membership in **this** workspace, and that the account is
still active:

```ts
const membership = await prisma.membership.findUnique({
  where: { workspaceId_userId: { workspaceId, userId } },
  include: { user: { select: { deactivatedAt: true } } },
});

if (!membership || membership.user.deactivatedAt !== null) {
  throw new HttpError(400, 'ASSIGNEE_NOT_MEMBER', '...');
}
```

`400` rather than `403`: the caller is allowed to assign tasks, but the value they sent is not a valid
assignee. The check runs **before** the write, so a rejected assignee leaves no partial row.

## Calendar dates are not instants

A due date is a day, not a moment. The API accepts `YYYY-MM-DD`, stores it at UTC midnight, and returns
the same string. That avoids the classic bug where a task due "24 December" shows as 23 December for a
user west of UTC.

The schema also rejects dates the regex would accept but the calendar does not (`2026-02-31`) by
parsing and round-tripping:

```ts
const dueDateSchema = z.iso.date().refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
});
```

## Filters narrow, they never widen

The list query starts from the approved `projectId` and `deletedAt: null`, then adds at most one
predicate per filter:

```ts
where: {
  projectId,
  deletedAt: null,
  ...statusWhere(filter.status),   // {} when 'all'
  ...priorityWhere(filter.priority),
  ...assigneeWhere(filter.assignee, viewerId),
}
```

`all` and `any` are query concepts, not stored values. `me` is translated to `req.user.id` on the
server; the client never gets to say whose "me" it is. Because the scope is applied first, a filter
can only remove rows, never add another project's tasks.

## Archived projects are read-only, not empty

Archiving means "stop work here", not "lose the history". The list and detail still work; create,
update and delete answer **409 `PROJECT_ARCHIVED`**. The service checks the project status it received
from the gate, so the rule is enforced even if the UI still renders a control.

## What to remember

- A nested resource trusts the **parent id from the gate**, never one from the body.
- Mount a gate middleware once instead of repeating the same query in every handler.
- 404 for out-of-scope ids, 403 for role; never leak existence across tenants.
- Read scoped before writing by primary key.
- Soft delete needs `deletedAt: null` on **every** read, not just the list.
- Validate a foreign key that also carries permission (an assignee) in the service.
- Store calendar dates at UTC midnight and return the same day.
- A filter narrows an authorised set; it never grants access.
