# QA: M8 Search and cursor pagination

**Milestone:** M8
**Status:** ready for testing
**Related spec:** `docs/specs/SPEC-004-search-pagination/`
**Last updated:** 2026-12-03

## Scope

This guide covers text search and cursor pagination for the projects list and the tasks list:
`q`, `limit`, `cursor`, `nextCursor`, **Load more**, debounce, reset on filter change, and the
loaded-window reload after a create, update, archive, restore or delete.

It does not re-test project lifecycle or task CRUD except where pagination changes what the section
shows after a mutation. Full-text ranking, fuzzy matching, offset/page numbers and total counts are
out of scope by design.

Automated coverage: `backend/src/test/db/projects.db.test.ts`, `tasks.db.test.ts`,
`project.service.spec.ts`, `task.service.spec.ts`, `project-list-section.spec.ts` and
`task-list-section.spec.ts`. This guide is the manual path a person takes.

## Prerequisites

- Node and npm installed; dependencies installed at the repository root.
- Docker Desktop running.
- The development database seeded with the demo accounts.
- `npm run dev` running (Angular on `http://localhost:4200`, API on `http://localhost:3000`).

## Setup

```powershell
docker compose up -d --wait
npm run db:seed -w backend
npm run dev
```

Open `http://localhost:4200` and sign in as `demo@worknest.local` / `worknest-demo`.

For the UI cases that need more than one page, create 21 or more rows in one list. The API script
below can create the data, or use the browser. The default page size is 20.

## Test data

| Account or value          | How it is created                   | Use                                  |
| ------------------------- | ----------------------------------- | ------------------------------------ |
| `demo@worknest.local`     | `npm run db:seed -w backend`        | `OWNER` of the test workspaces       |
| `teammate@worknest.local` | `npm run db:seed -w backend`        | `MEMBER` checks                      |
| `QA M8 …` workspaces      | Created by the API script           | Isolate the guide from existing data |
| `QA M8 …` projects/tasks  | Created by the API script or the UI | Search and paging cases              |

## Cases

| ID     | Area             | Steps                                                         | Expected result                                                                                      | Result  |
| ------ | ---------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------- |
| QA-001 | Project search   | In **Search projects**, type part of a project name           | After ~300 ms only matching projects remain; no request per keystroke                                | NOT RUN |
| QA-002 | Project search   | Clear the search field                                        | The previous list returns from the first page; no stale cursor                                       | NOT RUN |
| QA-003 | Project search   | Type a string that matches no project                         | **No projects match your search.** rather than the "no projects yet" copy                            | NOT RUN |
| QA-004 | Project filter   | With a search active, change **Show** to **Archived**         | Search is kept, results narrow to archived, and the list restarts at page one                        | NOT RUN |
| QA-005 | Project paging   | With 21+ active projects, click **Load more projects**        | The next 20 append; no duplicates; the button disappears when the last page is reached               | NOT RUN |
| QA-006 | Project create   | Create a project while a search and a filter are active       | Search and filter reset to empty/active; the new project is visible                                  | NOT RUN |
| QA-007 | Project mutation | Load two pages, then archive a project                        | The loaded window is rebuilt; rows do not jump back to a single page (request `limit` is the window) | NOT RUN |
| QA-008 | Task search      | In **Search tasks**, type part of a title                     | After ~300 ms only matching tasks remain                                                             | NOT RUN |
| QA-009 | Task search      | Search for a word that appears only in a description          | The task matches; title-only search is not required                                                  | NOT RUN |
| QA-010 | Task search      | Search for a deleted task's title                             | The deleted task never appears                                                                       | NOT RUN |
| QA-011 | Task filters     | With a search active, change **Status** to **Done**           | Search is kept, results narrow to done tasks, and the list restarts at page one                      | NOT RUN |
| QA-012 | Task paging      | With 21+ tasks, click **Load more tasks**                     | The next 20 append; the header count shows `N+` while another page exists                            | NOT RUN |
| QA-013 | Task create      | Create a task while a search and filters hide it              | Search and filters reset; the new task is visible                                                    | NOT RUN |
| QA-014 | Task mutation    | Load two pages, then change a task's status inline            | The loaded window is rebuilt; the row reflects the server result                                     | NOT RUN |
| QA-015 | Cross-scope      | Search workspace A for a name that also exists in workspace B | Only A's rows; the same for tasks across two projects                                                | NOT RUN |
| QA-016 | Error state      | Stop the API, then search or click **Load more**              | An error with **Try again** appears; restarting the API and retrying works                           | NOT RUN |
| QA-017 | Mobile           | Narrow the window to 360px                                    | Search field and Load more stack; controls stay reachable without horizontal scrolling               | NOT RUN |

## API checks

These run from the repository root while `npm run dev` is running. The script creates workspace A
(three projects, four tasks, one deleted) and workspace B (one project whose name also matches
`alpha`), then checks paging, search, scope and validation. It was executed on 2026-12-03 with the
results in the evidence log.

```powershell
$demoJar = Join-Path $env:TEMP 'worknest-m8-demo.cookies.txt'
$api = 'http://localhost:3000/api'

function Login($jar, $email, $password) {
  @{ email = $email; password = $password } | ConvertTo-Json -Compress |
    curl.exe -s -o NUL -c $jar -H 'Content-Type: application/json' --data-binary '@-' "$api/auth/login"
}

function NewWorkspace($name) {
  $response = @{ name = $name } | ConvertTo-Json -Compress |
    curl.exe -s -b $demoJar -H 'Content-Type: application/json' --data-binary '@-' "$api/workspaces"
  ($response | ConvertFrom-Json).data.workspace.id
}

function NewProject($workspaceId, $name, $description) {
  $body = @{ name = $name }
  if ($description) { $body.description = $description }
  $response = $body | ConvertTo-Json -Compress |
    curl.exe -s -b $demoJar -H 'Content-Type: application/json' --data-binary '@-' `
      "$api/workspaces/$workspaceId/projects"
  ($response | ConvertFrom-Json).data.project.id
}

function NewTask($workspaceId, $projectId, $body) {
  $response = $body | ConvertTo-Json -Compress |
    curl.exe -s -b $demoJar -H 'Content-Type: application/json' --data-binary '@-' `
      "$api/workspaces/$workspaceId/projects/$projectId/tasks"
  ($response | ConvertFrom-Json).data.task.id
}

function GetJson($url) {
  curl.exe -s -b $demoJar $url | ConvertFrom-Json
}

function Status($label, $jar, $method, $url) {
  $code = & curl.exe -s -o NUL -w '%{http_code}' -b $jar -X $method $url
  "$label -> $code"
}

Login $demoJar 'demo@worknest.local' 'worknest-demo'

$wsA = NewWorkspace 'QA M8 API A'
$wsB = NewWorkspace 'QA M8 API B'
$pA1 = NewProject $wsA 'QA M8 Alpha one'
$pA2 = NewProject $wsA 'QA M8 Beta two'
$pA3 = NewProject $wsA 'QA M8 Gamma three' 'has a needle in its description'
$pB = NewProject $wsB 'QA M8 Alpha secret'

$pPage1 = GetJson "$api/workspaces/$wsA/projects?limit=2"
$pPage2 = GetJson "$api/workspaces/$wsA/projects?limit=2&cursor=$($pPage1.data.nextCursor)"
"project page1: $(($pPage1.data.projects | ForEach-Object name) -join ', ') | next=$([bool]$pPage1.data.nextCursor)"
"project page2: $(($pPage2.data.projects | ForEach-Object name) -join ', ') | next=$([bool]$pPage2.data.nextCursor)"
$pagedIds = @($pPage1.data.projects.id) + @($pPage2.data.projects.id)
"project paging unique: $(($pagedIds | Sort-Object -Unique).Count) of 3"

$pSearch = GetJson "$api/workspaces/$wsA/projects?q=NEEDLE"
"project search description: $(($pSearch.data.projects | ForEach-Object name) -join ', ')"
$pScoped = GetJson "$api/workspaces/$wsA/projects?q=ALPHA"
"project search scoped: $(($pScoped.data.projects | ForEach-Object name) -join ', ')"

$tA1 = NewTask $wsA $pA1 @{ title = 'QA M8 Alpha first' }
$tA2 = NewTask $wsA $pA1 @{ title = 'QA M8 Beta second' }
$tA3 = NewTask $wsA $pA1 @{ title = 'QA M8 Gamma third'; description = 'needle in task description' }
$tDeleted = NewTask $wsA $pA1 @{ title = 'QA M8 Alpha deleted' }
$tOther = NewTask $wsA $pA2 @{ title = 'QA M8 Alpha other project' }
curl.exe -s -o NUL -b $demoJar -X DELETE "$api/workspaces/$wsA/projects/$pA1/tasks/$tDeleted" | Out-Null

$tPage1 = GetJson "$api/workspaces/$wsA/projects/$pA1/tasks?limit=2"
$tPage2 = GetJson "$api/workspaces/$wsA/projects/$pA1/tasks?limit=2&cursor=$($tPage1.data.nextCursor)"
"task page1: $(($tPage1.data.tasks | ForEach-Object title) -join ', ') | next=$([bool]$tPage1.data.nextCursor)"
"task page2: $(($tPage2.data.tasks | ForEach-Object title) -join ', ') | next=$([bool]$tPage2.data.nextCursor)"
$taskIds = @($tPage1.data.tasks.id) + @($tPage2.data.tasks.id)
"task paging unique: $(($taskIds | Sort-Object -Unique).Count) of 3 (deleted excluded)"

$tSearch = GetJson "$api/workspaces/$wsA/projects/$pA1/tasks?q=NEEDLE"
"task search description: $(($tSearch.data.tasks | ForEach-Object title) -join ', ')"
$tScoped = GetJson "$api/workspaces/$wsA/projects/$pA1/tasks?q=ALPHA"
"task search scoped: $(($tScoped.data.tasks | ForEach-Object title) -join ', ')"

Status 'projects empty q (expect 400)' $demoJar GET "$api/workspaces/$wsA/projects?q="
Status 'projects limit=0 (expect 400)' $demoJar GET "$api/workspaces/$wsA/projects?limit=0"
Status 'projects limit=101 (expect 400)' $demoJar GET "$api/workspaces/$wsA/projects?limit=101"
Status 'projects bad cursor (expect 400)' $demoJar GET "$api/workspaces/$wsA/projects?cursor=not-a-uuid"
Status 'projects q over 100 chars (expect 400)' $demoJar GET "$api/workspaces/$wsA/projects?q=$('a' * 101)"
Status 'tasks empty q (expect 400)' $demoJar GET "$api/workspaces/$wsA/projects/$pA1/tasks?q="
Status 'tasks limit=0 (expect 400)' $demoJar GET "$api/workspaces/$wsA/projects/$pA1/tasks?limit=0"
Status 'tasks limit=101 (expect 400)' $demoJar GET "$api/workspaces/$wsA/projects/$pA1/tasks?limit=101"
Status 'tasks bad cursor (expect 400)' $demoJar GET "$api/workspaces/$wsA/projects/$pA1/tasks?cursor=not-a-uuid"
Status 'cross-workspace project (expect 404)' $demoJar GET "$api/workspaces/$wsA/projects/$pB/tasks?q=alpha"

$anonymousCode = & curl.exe -s -o NUL -w '%{http_code}' "$api/workspaces/$wsA/projects?q=alpha"
"no session project search (expect 401) -> $anonymousCode"
$anonymousTaskCode = & curl.exe -s -o NUL -w '%{http_code}' `
  "$api/workspaces/$wsA/projects/$pA1/tasks?q=alpha"
"no session task search (expect 401) -> $anonymousTaskCode"
```

Expected output, recorded from the actual run:

```text
project page1: QA M8 Gamma three, QA M8 Beta two | next=True
project page2: QA M8 Alpha one | next=False
project paging unique: 3 of 3
project search description: QA M8 Gamma three
project search scoped: QA M8 Alpha one
task page1: QA M8 Gamma third, QA M8 Beta second | next=True
task page2: QA M8 Alpha first | next=False
task paging unique: 3 of 3 (deleted excluded)
task search description: QA M8 Gamma third
task search scoped: QA M8 Alpha first
projects empty q (expect 400) -> 400
projects limit=0 (expect 400) -> 400
projects limit=101 (expect 400) -> 400
projects bad cursor (expect 400) -> 400
projects q over 100 chars (expect 400) -> 400
tasks empty q (expect 400) -> 400
tasks limit=0 (expect 400) -> 400
tasks limit=101 (expect 400) -> 400
tasks bad cursor (expect 400) -> 400
cross-workspace project (expect 404) -> 404
no session project search (expect 401) -> 401
no session task search (expect 401) -> 401
```

The JSON bodies are piped through `ConvertTo-Json` because Windows PowerShell 5.1 mangles embedded
double quotes passed directly to a native command.

## Accessibility checks

- Tab to the search field: it has a visible label (**Search projects** / **Search tasks**) and a hint;
  focus is visible.
- Typing does not require pressing Enter; the list updates after the debounce.
- **Load more** is reachable by keyboard, disabled while its request is in flight, and its label names
  the resource, not just "More".
- The loading-more message uses `role="status"` and `aria-live="polite"`; it is not an alert.
- Empty copy is plain text, so it is read as part of the page rather than as an error.
- The task header count is text; `+` is not the only signal that more rows exist.
- At 360px the search field and the Load more button remain reachable without horizontal scrolling.

## Cleanup

```powershell
'DELETE FROM "Workspace" WHERE name LIKE ''QA M8%'';' |
  docker compose exec -T db psql -U worknest -d worknest
Remove-Item (Join-Path $env:TEMP 'worknest-m8-demo.cookies.txt') -ErrorAction SilentlyContinue
```

Projects cascade from a workspace and tasks cascade from a project, so deleting the `QA M8 …`
workspaces removes the test rows. The script run on 2026-12-03 removed 2 workspaces and left 0.

## Known gaps / SKIPs

- SKIP: 17 UI cases. The API and automated tests ran; the browser pass is left to the user, as in M6
  and M7. None of the UI cases is claimed as passed.
- SKIP: full-text relevance ranking, fuzzy typos and stemming. Search is a literal substring match.
- SKIP: a `pg_trgm` index. `ILIKE '%q%'` cannot use a btree index; adding a trigram index is deferred
  until a measured slow query justifies the extension and migration.
- SKIP: an offset/page-number mode and total counts. The contract is cursor-only by design.
- SKIP: a loaded window larger than 100 rows. A mutation rebuilds at most 100; beyond that the window
  shrinks to the server cap.
- Not covered: saved searches, sorting controls, cross-resource search, comments and attachments.

## Evidence log

| Date       | Commit  | Tester       | Cases run  | Result      | Notes                                                                                                                                                                                                                      |
| ---------- | ------- | ------------ | ---------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-03 | pending | orchestrator | API checks | PASS        | 2-page project/task paging had 3 unique rows each; description search and cross-workspace scope passed; deleted task excluded; `400` for empty/over-long `q`, bad `limit`/`cursor`; `404` cross-workspace; `401` anonymous |
| 2026-12-03 | pending | —            | 0/17 UI    | NOT RUN yet | User runs the browser pass after sign-off                                                                                                                                                                                  |
