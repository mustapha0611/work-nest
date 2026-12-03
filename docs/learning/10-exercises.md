# 10 — Exercises: search and cursor pagination

These follow [10-search-and-cursor-pagination.md](10-search-and-cursor-pagination.md). Run them from the
repository root with the database and API available.

## 1. Watch an offset drift, then fix it with a cursor

1. Create five projects in one workspace, newest first. Request the first two:

   ```powershell
   curl.exe -s -b $demoJar "$api/workspaces/$ws/projects?limit=2" | ConvertFrom-Json |
     Select-Object -ExpandProperty data
   ```

2. Note the ids. Insert a new project, then request the second page with `cursor=<last id>`.
3. Repeat the thought experiment with `OFFSET 2` (the API does not expose offset; write the SQL on
   paper or run it in `psql`).

**Question:** which row would an offset-based page two repeat after the insert, and why does the
keyset cursor not repeat it?

## 2. Prove `limit + 1`

1. Create exactly two projects.
2. Request `?limit=2`. `nextCursor` should be `null`.
3. Create a third, request `?limit=2` again. `nextCursor` should be the second id.
4. Ask for `?limit=101` and `?limit=0`.

**Question:** how many rows does the service read in step 3, and why is that cheaper than a second
`count` query? What status code do the invalid limits return?

## 3. Search across scope

1. Create workspace A and workspace B, each with a project named `Shared name`.
2. As the owner, search workspace A for `shared`.

   ```powershell
   curl.exe -s -b $demoJar "$api/workspaces/$wsA/projects?q=SHARED" | ConvertFrom-Json |
     Select-Object -ExpandProperty data
   ```

3. Expected: only A's project. Repeat for tasks in two projects of the same workspace.

**Question:** which predicate makes the cross-tenant result impossible even though `q` is the same?
Would the answer change if search ran before the scope?

## 4. Read the debounce

1. Open the browser dev tools network panel on a project page.
2. Type `brief` into **Search tasks** quickly.
3. Count the requests.

**Question:** how many requests did you expect from `debounceTime(300)` plus
`distinctUntilChanged()`, and what would the count be without them? Why is trimming the value before
the comparison important?

## 5. Break the loaded window

1. Create 25 tasks.
2. Load the first page, click **Load more tasks**, then delete one task (as an admin).
3. Watch the next request's `limit` in the network panel.

**Question:** why is `limit` 25 rather than 20, and what happens at 101 loaded rows? Name the two
numbers that clamp it and the file that owns them.

## 6. Search index trade-off

1. Read the `searchWhere` functions in `projects.service.ts` and `tasks.service.ts`.
2. Explain why `ILIKE '%term%'` cannot use a btree index.
3. Sketch what a `pg_trgm` GIN index would change and list the migration and operational costs it
   adds.

**Question:** what evidence would justify adding that index now, and why is "it might be slow" not
enough? Which list query would you measure first?
