# 09 — Exercises: tasks and soft delete

These follow [09-tasks-and-soft-delete.md](09-tasks-and-soft-delete.md). Run them from the repository
root with the database and API available.

## 1. Prove the second level of scope

1. Sign in as `demo@worknest.local`, create workspace A, and two projects in it: P1 and P2.
2. Create a task in P2.
3. Copy the task id and request it through P1:

   ```powershell
   curl.exe -s -w "`ncode=%{http_code}`n" -b $demoJar `
     "http://localhost:3000/api/workspaces/$wsA/projects/$projectP1/tasks/$taskInP2"
   ```

4. Expected: `404 TASK_NOT_FOUND`. A `403` would confirm the task exists in P2.

**Question:** `requireProject` runs before the task handler. Which query would you have to change to
make a task from P2 readable through P1, and why is that a security bug rather than a UX one?

## 2. Watch a soft delete

1. Create a task and note its id.
2. Delete it as `demo@worknest.local`.
3. Read it again, then list the project.
4. Inspect the row in the database:

   ```powershell
   'SELECT id, title, "deletedAt" FROM "Task" WHERE id = ''<task-id>'';' |
     docker compose exec -T db psql -U worknest -d worknest
   ```

**Question:** the row is still there. Explain in one sentence why the API still answers `404`, and
name the two clauses in `tasks.service.ts` that make it disappear from reads.

## 3. Break the delete role gate

1. Add `teammate@worknest.local` to A as `MEMBER`.
2. As the teammate, delete a task:

   ```powershell
   curl.exe -s -o NUL -w "code=%{http_code}`n" -b $mateJar -X DELETE `
     "http://localhost:3000/api/workspaces/$wsA/projects/$projectP1/tasks/$taskId"
   ```

3. Expected: `403 FORBIDDEN`, and `deletedAt` stays null.

**Question:** the Angular section hides the Delete button for a member. If you removed
`requireAdmin` from the route but left the service unchanged, would the request succeed? Read the
service signature before answering.

## 4. Assign across tenants

1. Create workspace B and add a different account to it, or use a second seeded account.
2. As the owner of A, try to create a task in A with that account's user id as `assigneeId`.
3. Expected: `400 ASSIGNEE_NOT_MEMBER`, and no task row written.

**Question:** why is this `400` and not `403`, and why must the check include
`user.deactivatedAt` rather than only the membership row?

## 5. Archived project

1. Create a task, then archive its project.
2. List the tasks: they should still be readable.
3. Try to change a task's status and try to create another.
4. Expected: both mutations are `409 PROJECT_ARCHIVED`.

**Question:** the UI hides the controls when the project is archived. Which line in the service still
enforces the rule if someone calls the API directly?

## 6. Read the tests

Open `backend/src/test/db/tasks.db.test.ts` and find:

- a test that would fail if `listTasks` dropped `deletedAt: null`;
- a test that would fail if the service used `findUnique({ where: { id: taskId } })`;
- a test that would fail if `MEMBER` could delete;
- a test that would fail if an assignee from another workspace were accepted.

For each, write one sentence explaining what the test protects. Then pick one and describe the
smallest code change that would make it fail.
