# 11 — Exercises

These follow [11-dashboard-aggregation.md](11-dashboard-aggregation.md). Work in a scratch branch and
undo the experiments afterwards; nothing here is a required feature.

## 1. Predict the numbers

Seed one workspace with:

- 2 active projects and 1 archived project;
- 3 `TODO` tasks in active projects, one due yesterday;
- 1 `IN_PROGRESS` task due yesterday;
- 1 `DONE` task due last week;
- 1 `TODO` task due today;
- 1 soft-deleted task;
- 1 task in the archived project.

Write down the six counts and the recent titles **before** calling the endpoint. Then seed it and
compare. If a number differs, find the predicate responsible rather than changing the test.

## 2. Break the scope on purpose

In `getWorkspaceDashboard`, temporarily replace `workspaceId` in `liveTasks` with a second
workspace's id. Run the DB tests.

Which tests fail? Are they the ones you expected? Restore the code, then explain why the membership
gate alone is not enough if a service later reintroduces a client-supplied id.

## 3. Move the day boundary

Change `startOfTodayUtc()` to use `getFullYear()`, `getMonth()` and `getDate()` (local time). Run the
overdue tests in two timezones, or change your machine's timezone for one run.

What happens to a task due today? What happens to a task due yesterday near midnight? Explain why a
calendar-day field stored at UTC midnight should not use local midnight for "today".

## 4. Compare `count` with `groupBy`

Rewrite the three status counts as one `prisma.task.groupBy`. Run typecheck and the DB tests.

- Did the types stay honest, or did you need a cast?
- Did the query count drop enough to matter at this scale?
- When would you prefer `groupBy` anyway?

Write a one-paragraph rule for choosing between them.

## 5. Remove the transaction

Change `prisma.$transaction([...])` to a plain `Promise.all([...])`.

The tests will still pass because they do not race a write. Explain the window in which the counts
and the recent list could disagree, and describe a test that might expose it (hint: two concurrent
requests, one writing).

## 6. Make the recent list lie

Temporarily change `orderBy: { id: 'desc' }` to `orderBy: { createdAt: 'asc' }`.

Which tests fail? Is the old order still "correct" but different, or actually wrong? What does UUID
v7 buy you here compared with UUID v4?

## 7. Frontend state review

Open `dashboard-section.ts` and answer:

- Why does the component keep `dashboard` as `WorkspaceDashboard | null` instead of six separate
  count signals?
- What should happen if the user navigates from workspace A to workspace B without a full reload?
  Does the current component refetch? Is that a bug for this app's routing?
- The section renders an error and a **Try again** button. Why does it not render a not-found screen
  like the parent workspace page?

## 8. Accessibility pass

Using only the keyboard and a screen reader (or the accessibility tree in DevTools):

- Tab to a recent-task link. Is the announced name the task title?
- Navigate the stat groups. Are the numbers and labels read together, or as disconnected fragments?
- Trigger the error state by stopping the API. Is the message announced as an alert?
- At 360px, can you reach every link without horizontal scrolling?

Record any rough edges. Do not fix styling by removing labels.

## 9. Design a next dashboard number

Pick one addition from this list:

- tasks assigned to the current user;
- tasks due in the next seven days;
- projects with no open tasks;
- tasks completed this week.

For your choice, write the exact `where` predicate, the time boundary, and one test case that would
catch a forgotten archived-project or deleted-task filter. Do not implement it unless the next
milestone asks for it.

## 10. Explain it back

In five sentences or fewer, explain to a frontend developer why:

1. the dashboard is one endpoint rather than three;
2. the service ignores the URL's workspace id;
3. archived projects are counted but their tasks are not;
4. `overdue` is computed rather than stored;
5. no cache was added yet.
