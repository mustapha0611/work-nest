# 11 — Dashboard aggregation

The M9 dashboard answers a different question from the list endpoints. The lists return rows; the
dashboard returns **numbers about rows**. That shift brings its own problems: scope, exclusion rules,
time boundaries, and making several counts agree with one list.

## One endpoint, one snapshot

A dashboard made of three requests would be simpler to write and worse to use. The page would need
three loading states, and a task created between requests could increment one count but not appear in
the list. M9 uses one endpoint and one database transaction:

```ts
const [activeProjects, archivedProjects, todo, inProgress, done, overdue, recentTasks] =
  await prisma.$transaction([
    prisma.project.count({ where: { workspaceId, status: 'ACTIVE' } }),
    prisma.project.count({ where: { workspaceId, status: 'ARCHIVED' } }),
    prisma.task.count({ where: { ...liveTasks, status: 'TODO' } }),
    // ...
    prisma.task.findMany({
      where: liveTasks,
      orderBy: { id: 'desc' },
      take: RECENT_TASK_LIMIT,
      include: {
        project: { select: { name: true } },
        assignee: { select: { id: true, displayName: true } },
      },
    }),
  ]);
```

`$transaction` accepts an array of read queries and runs them in one transaction. Every statement
sees the same snapshot, so the counts and the rows cannot disagree about a concurrent write.

**Why explicit counts instead of `groupBy`?** `groupBy` is the obvious SQL shape: one query returns
`TODO: 4, IN_PROGRESS: 1, DONE: 3`. In this Prisma version its generated return type is awkward to
narrow, and the service would need casts or defensive checks. Seven indexed counts are still cheap at
this scale, read clearly, and keep every value a `number`. If the dashboard grows many more groups,
revisit `groupBy` or a typed raw query with a measured query plan — not on appearance.

## Scope first, then exclusions

The membership gate already proved the caller belongs to the workspace and attached
`req.membership.workspaceId`. The handler passes **that** id to the service:

```ts
const membership = requireMembership(req);
const dashboard = await getWorkspaceDashboard(membership.workspaceId);
```

The route still has `:workspaceId` in its URL, but the service never reads it. A client-supplied id
is an address, not proof. This is the same rule as projects and tasks; the dashboard simply repeats
it for a read that spans several tables.

On top of the workspace scope, one predicate defines "live work":

```ts
const liveTasks = {
  deletedAt: null,
  project: { workspaceId, status: 'ACTIVE' as const },
} satisfies Prisma.TaskWhereInput;
```

- `deletedAt: null` — soft-deleted tasks are gone from every task list and every number.
- `project.status = ACTIVE` — archived projects are history. Their tasks stay readable through the
  project route, but counting them as live work would overstate the dashboard.

The predicate is defined once and spread into each query, so a future task count cannot forget one
half of it.

## Dates: "overdue" is a comparison, not a column

There is no `overdue` column. A task is overdue when it is not done and its due date is before today:

```ts
prisma.task.count({
  where: { ...liveTasks, status: { not: 'DONE' }, dueDate: { lt: today } },
});
```

`dueDate` is a calendar day stored at UTC midnight. If "today" used the viewer's local midnight, the
same task could be overdue for a member in one timezone and not another. The service computes UTC
midnight from `getUTCFullYear()`, `getUTCMonth()` and `getUTCDate()`, and the UI repeats the same
rule for the per-row badge using a `YYYY-MM-DD` string comparison.

Two consequences worth remembering:

- A task due **today** is not overdue (`lt`, not `lte`).
- A `DONE` task is never overdue, even if it finished late. Whether it was late is a different,
  future report; this dashboard reports work that needs attention now.

## A DTO with no accidental leaks

The recent list needs a project name that lives on another table and an assignee that lives on a
third. `include` fetches them, but the response is assembled by a mapper:

```ts
toDashboardRecentTask({
  id: task.id,
  projectId: task.projectId,
  projectName: task.project.name,
  // ...
  assignee: task.assignee, // already narrowed to { id, displayName }
  createdAt: task.createdAt,
});
```

The mapper turns `Date` into ISO strings and `dueDate` into `YYYY-MM-DD`. It never spreads a database
row, so a future private column does not become public by accident. The relation selects are narrow
for the same reason: the response has no email, password hash, session or internal counter.

## The frontend: a section that owns its request

`DashboardSection` follows the same pattern as the projects and tasks sections. It receives only
`workspaceId`, loads once in `ngOnInit`, and keeps three states: data, loading and error. The parent
workspace page does not know how the dashboard is fetched.

```ts
protected readonly dashboard = signal<WorkspaceDashboard | null>(null);
protected readonly loading = signal(true);
protected readonly errorMessage = signal<string | null>(null);
```

The server owns the counts. The component mirrors only the **overdue badge** rule for individual rows:

```ts
protected isOverdue(task: DashboardRecentTask): boolean {
  return task.status !== 'DONE' && task.dueDate !== null && task.dueDate < todayUtc();
}
```

Duplicating that one comparison is acceptable because it is a presentation rule over an
already-fetched date, and the server's count remains the source of truth. If the rule grows (for
example a grace period), move it to a shared helper or return an `isOverdue` flag from the API.

## No migration, no cache (yet)

This milestone adds no table, column or index. The existing `(workspaceId, status)` index on
`Project` and `(projectId, status)` index on `Task` narrow the rows before the filters run. The
recent-task query adds `ORDER BY id DESC LIMIT 5`, which the primary key serves.

Caching is deliberately absent. It would introduce staleness and invalidation rules for a page that
currently runs seven small indexed queries on demand. The evidence that would justify it is measured
latency or database load, not a feeling that dashboards "should" cache.

## Testing aggregation

The DB tests seed real rows and assert numbers, because a mocked Prisma would accept a forgotten
`workspaceId` or `deletedAt` filter. The cases that matter:

- an empty workspace returns zeros and `[]`;
- counts exclude another workspace's rows;
- archived projects' tasks and deleted tasks disappear from task counts and recent rows;
- overdue ignores done, today, future and deleted tasks;
- recent tasks are capped at five, newest first;
- `401`, `404` and `400` match the rest of the workspace routes.

The frontend tests cover the four visual states plus the overdue badge. They do not re-test the
counting; that belongs to the database, where the filters actually run.

## Now / Next / Later

- **Now:** scoped counts, one snapshot, indexed queries, explicit exclusions, honest empty/error
  states.
- **Next:** a "my tasks" count or assignee filter, if the next milestone needs a personal view. That
  is a new query, not a change to this one.
- **Later:** caching or materialised counts when measured load justifies invalidation complexity; a
  `pg_trgm` index if search queries become slow. Neither is added on speculation.

Read the exercises in [11-exercises.md](11-exercises.md) before moving on.
