# 08 — Exercises: projects and lifecycle

These follow [08-projects-and-lifecycle.md](08-projects-and-lifecycle.md). Run them from the
repository root with the database and API available.

## 1. Prove the scope

1. Sign in as `demo@worknest.local` and create two workspaces, A and B.
2. Create a project in B.
3. Copy the project id and request it under A:

   ```powershell
   curl.exe -s -w "`ncode=%{http_code}`n" -b $demoJar `
     "http://localhost:3000/api/workspaces/$wsA/projects/$projectInB"
   ```

4. Expected: `404 PROJECT_NOT_FOUND`. A `403` here would be a bug: it would confirm the project
   exists in B.

**Question:** which line in `projects.service.ts` makes this true, and what would change if it used
`findUnique({ where: { id } })`?

## 2. Break the role gate on purpose

1. Add `teammate@worknest.local` to A as `MEMBER`.
2. As the teammate, list projects: it should be `200`.
3. As the teammate, try to create one:

   ```powershell
   @{ name = 'Sneaky' } | ConvertTo-Json -Compress |
     curl.exe -s -w "`ncode=%{http_code}`n" -b $mateJar -H 'Content-Type: application/json' `
       --data-binary '@-' "http://localhost:3000/api/workspaces/$wsA/projects"
   ```

4. Expected: `403 FORBIDDEN`, and no row written.

**Question:** if you removed `requireAdmin` from the route but left the service unchanged, what would
happen? (Look at the service signature: it does not receive a role.)

## 3. Archive, restore, archive

1. Archive a project twice. Compare the two `archivedAt` values.
2. Restore it twice. Compare `status` and `archivedAt`.
3. List with `status=active`, `status=archived` and `status=all` after each step.

**Question:** why is "keep the first `archivedAt`" more useful than overwriting it on every archive?

## 4. Validation boundaries

Send a one-character name, an 81-character name, and a 501-character description. All should be
`400 INVALID_REQUEST` and write nothing. Then send `description: null` in a `PATCH` and confirm the
column is cleared rather than set to the string `"null"`.

## 5. Read the tests

Open `backend/src/test/db/projects.db.test.ts` and find:

- a test that would fail if the service dropped the `workspaceId` filter;
- a test that would fail if `MEMBER` could archive;
- a test that would fail if archive overwrote `archivedAt` every time.

For each, write one sentence explaining what the test protects.

## 6. Optional: add the missing test

The current suite covers cross-workspace **reads and writes**, but not a cross-workspace **list** with
a status filter. Add a database test that creates archived projects in A and B, then asks A for
`status=archived` and asserts only A's project comes back. This is the test that would catch a filter
applied before the scope.
