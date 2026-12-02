# QA: M7 Tasks

**Milestone:** M7
**Status:** ready for testing
**Related spec:** `docs/specs/SPEC-003-tasks/`
**Last updated:** 2026-12-02

## Scope

This guide covers the task API and the Angular tasks section on the project detail page: listing,
the three filters, create, inline status/priority changes, soft delete, role visibility, archived
projects, assignee validation and the refusal paths the UI hides.

It does not re-test workspace or project behaviour except where a task request depends on it. Full
task editing (title, description, due date, assignee) has no UI yet; the API supports it and is
checked below.

Automated coverage: `backend/src/test/db/tasks.db.test.ts`, `task.service.spec.ts`,
`task-list-section.spec.ts` and `project-detail-page.spec.ts`. This guide is the manual path a person
actually takes, not a replacement for those tests.

## Prerequisites

- Node and npm installed; dependencies installed at the repository root.
- Docker Desktop running.
- The development database seeded with the two demo accounts.
- `npm run dev` running (Angular on `http://localhost:4200`, API on `http://localhost:3000`).

## Setup

```powershell
docker compose up -d --wait
npm run db:seed -w backend
npm run dev
```

Open `http://localhost:4200` and sign in as `demo@worknest.local` / `worknest-demo`.

## Test data

| Account or value          | How it is created                   | Use                                  |
| ------------------------- | ----------------------------------- | ------------------------------------ |
| `demo@worknest.local`     | `npm run db:seed -w backend`        | `OWNER` of the test workspaces       |
| `teammate@worknest.local` | `npm run db:seed -w backend`        | Added as `MEMBER` to workspace A     |
| `QA M7 …` workspaces      | Created by the API script           | Isolate the guide from existing data |
| `QA M7 …` projects/tasks  | Created by the API script or the UI | Task cases                           |

## Cases

| ID     | Area            | Steps                                                   | Expected result                                                                             | Result  |
| ------ | --------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------- |
| QA-001 | Empty state     | Open a project with no tasks                            | **Tasks** heading; **No tasks yet. Create the first one.**; create form visible             | NOT RUN |
| QA-002 | Create          | Enter a title and description; submit                   | Task appears at the top; form resets; status **To do**, priority **Medium**, **Unassigned** | NOT RUN |
| QA-003 | Create optional | Create a task with only a title                         | Task appears; no description line; no due date                                              | NOT RUN |
| QA-004 | Validation      | Submit a one-character title                            | Inline **Use at least 2 characters.**; no request sent                                      | NOT RUN |
| QA-005 | Validation      | Submit a 201-character title                            | Inline **Use at most 200 characters.**; no request sent                                     | NOT RUN |
| QA-006 | Validation      | Enter a 2001-character description; submit              | Inline **Use at most 2000 characters.**; no request sent                                    | NOT RUN |
| QA-007 | Create full     | Create a task with priority, due date and an assignee   | Card shows priority, **Due 24 Dec 2026** and the assignee name                              | NOT RUN |
| QA-008 | Overdue         | Create a task due yesterday and leave it not done       | Card shows a **danger**-toned **Overdue** badge                                             | NOT RUN |
| QA-009 | Status inline   | Change a task's status select to **Done**               | Card reloads as Done; title struck through; badge **Done**                                  | NOT RUN |
| QA-010 | Priority inline | Change a task's priority select to **Urgent**           | Card reloads with the new priority                                                          | NOT RUN |
| QA-011 | Filter status   | Set **Status** to **Done**                              | Only done tasks; or **No tasks match these filters.**                                       | NOT RUN |
| QA-012 | Filter priority | Set **Priority** to **High**                            | Only high-priority tasks                                                                    | NOT RUN |
| QA-013 | Filter assignee | Set **Assignee** to **Me**, then **Unassigned**         | Only tasks assigned to the caller, then only unassigned tasks                               | NOT RUN |
| QA-014 | Filter reset    | Create a task while filters hide it                     | Filters reset to all/any and the new task is visible                                        | NOT RUN |
| QA-015 | MEMBER view     | Sign in as the teammate; open workspace A and a project | Tasks list, filters, create form and inline selects visible; no **Delete** button           | NOT RUN |
| QA-016 | MEMBER update   | As the teammate, change a task's status                 | Change persists after a reload                                                              | NOT RUN |
| QA-017 | ADMIN delete    | As the owner, click **Delete**, then **Confirm delete** | Task disappears; the row survives in the database with `deletedAt` set                      | NOT RUN |
| QA-018 | Delete cancel   | Click **Delete**, then **Cancel**                       | Nothing changes                                                                             | NOT RUN |
| QA-019 | Archived        | Archive a project, open its detail page                 | Tasks still listed; muted archived notice; no create form, inline selects or delete         | NOT RUN |
| QA-020 | Error state     | Stop the API; open a project                            | Tasks section shows an error with **Try again**; restart the API and retry works            | NOT RUN |
| QA-021 | Mobile          | Narrow the window to 360px                              | Task cards and filter grid stack; controls stay reachable without horizontal scrolling      | NOT RUN |

## API checks

These cover refusals the UI hides on purpose. Run from the repository root while `npm run dev` is
running. The script creates workspace A (teammate is a `MEMBER`), workspace B (teammate is not), two
projects in A and one in B, then exercises the task routes.

```powershell
$demoJar = Join-Path $env:TEMP 'worknest-demo.cookies.txt'
$mateJar = Join-Path $env:TEMP 'worknest-teammate.cookies.txt'
$api = 'http://localhost:3000/api'

function Login($jar, $email, $password) {
  @{ email = $email; password = $password } | ConvertTo-Json -Compress |
    curl.exe -s -o NUL -c $jar -H 'Content-Type: application/json' --data-binary '@-' "$api/auth/login"
}

Login $demoJar 'demo@worknest.local' 'worknest-demo'
Login $mateJar 'teammate@worknest.local' 'worknest-teammate'

function NewWorkspace($name) {
  $response = @{ name = $name } | ConvertTo-Json -Compress |
    curl.exe -s -b $demoJar -H 'Content-Type: application/json' --data-binary '@-' "$api/workspaces"
  ($response | ConvertFrom-Json).data.workspace.id
}

function NewProject($workspaceId, $name) {
  $response = @{ name = $name } | ConvertTo-Json -Compress |
    curl.exe -s -b $demoJar -H 'Content-Type: application/json' --data-binary '@-' `
      "$api/workspaces/$workspaceId/projects"
  ($response | ConvertFrom-Json).data.project.id
}

function NewTask($jar, $workspaceId, $projectId, $body) {
  $response = $body | ConvertTo-Json -Compress |
    curl.exe -s -b $jar -H 'Content-Type: application/json' --data-binary '@-' `
      "$api/workspaces/$workspaceId/projects/$projectId/tasks"
  ($response | ConvertFrom-Json).data.task.id
}

function Status($label, $jar, $method, $url) {
  $code = & curl.exe -s -o NUL -w '%{http_code}' -b $jar -X $method $url
  "$label -> $code"
}

function StatusJson($label, $jar, $method, $url, $payload) {
  $json = $payload | ConvertTo-Json -Compress
  $code = $json | curl.exe -s -o NUL -w '%{http_code}' -b $jar -X $method `
    -H 'Content-Type: application/json' --data-binary '@-' $url
  "$label -> $code"
}

$wsA = NewWorkspace 'QA M7 API A'
$wsB = NewWorkspace 'QA M7 API B'
$projectA1 = NewProject $wsA 'QA M7 Project A1'
$projectA2 = NewProject $wsA 'QA M7 Project A2'
$projectB = NewProject $wsB 'QA M7 Project B'

@{ email = 'teammate@worknest.local'; role = 'MEMBER' } | ConvertTo-Json -Compress |
  curl.exe -s -o NUL -b $demoJar -H 'Content-Type: application/json' --data-binary '@-' `
    "$api/workspaces/$wsA/members"

$taskA1 = NewTask $demoJar $wsA $projectA1 @{ title = 'QA M7 owner task' }
$taskA2 = NewTask $demoJar $wsA $projectA2 @{ title = 'QA M7 other project' }
$memberTask = NewTask $mateJar $wsA $projectA1 @{ title = 'QA M7 member task' }

Status 'member lists tasks in A1 (expect 200)' `
  $mateJar GET "$api/workspaces/$wsA/projects/$projectA1/tasks"
StatusJson 'member creates in A1 (expect 201)' `
  $mateJar POST "$api/workspaces/$wsA/projects/$projectA1/tasks" `
  @{ title = 'QA M7 member create check' }
StatusJson 'member deletes a task (expect 403)' `
  $mateJar DELETE "$api/workspaces/$wsA/projects/$projectA1/tasks/$memberTask" @{}
Status 'cross-project task read (expect 404)' `
  $demoJar GET "$api/workspaces/$wsA/projects/$projectA1/tasks/$taskA2"
Status 'cross-workspace project (expect 404)' `
  $demoJar GET "$api/workspaces/$wsA/projects/$projectB/tasks"
StatusJson 'assignee outside workspace B (expect 400)' `
  $demoJar POST "$api/workspaces/$wsB/projects/$projectB/tasks" `
  @{ title = 'QA M7 bad assignee'; assigneeId = '00000000-0000-4000-8000-000000000000' }
StatusJson 'impossible due date (expect 400)' `
  $demoJar POST "$api/workspaces/$wsA/projects/$projectA1/tasks" `
  @{ title = 'QA M7 bad date'; dueDate = '2026-02-31' }
$anonymousCode = & curl.exe -s -o NUL -w '%{http_code}' `
  "$api/workspaces/$wsA/projects/$projectA1/tasks"
"no session lists tasks (expect 401) -> $anonymousCode"

$before = (curl.exe -s -b $demoJar "$api/workspaces/$wsA/projects/$projectA1/tasks" |
  ConvertFrom-Json).data.tasks.Count
$deleted = curl.exe -s -b $demoJar -X DELETE `
  "$api/workspaces/$wsA/projects/$projectA1/tasks/$taskA1" | ConvertFrom-Json
$after = (curl.exe -s -b $demoJar "$api/workspaces/$wsA/projects/$projectA1/tasks" |
  ConvertFrom-Json).data.tasks.Count
"soft delete -> deletedAt set: $($null -ne $deleted.data.task.deletedAt); list $before -> $after"
Status 'read a deleted task (expect 404)' `
  $demoJar GET "$api/workspaces/$wsA/projects/$projectA1/tasks/$taskA1"
Status 'delete a deleted task (expect 404)' `
  $demoJar DELETE "$api/workspaces/$wsA/projects/$projectA1/tasks/$taskA1"

curl.exe -s -o NUL -b $demoJar -X POST "$api/workspaces/$wsA/projects/$projectA1/archive"
StatusJson 'create in an archived project (expect 409)' `
  $demoJar POST "$api/workspaces/$wsA/projects/$projectA1/tasks" @{ title = 'QA M7 too late' }
StatusJson 'update in an archived project (expect 409)' `
  $demoJar PATCH "$api/workspaces/$wsA/projects/$projectA1/tasks/$memberTask" @{ status = 'DONE' }
Status 'delete in an archived project (expect 409)' `
  $demoJar DELETE "$api/workspaces/$wsA/projects/$projectA1/tasks/$memberTask"
curl.exe -s -o NUL -b $demoJar -X POST "$api/workspaces/$wsA/projects/$projectA1/restore"

$doneTask = NewTask $demoJar $wsA $projectA1 @{ title = 'QA M7 done'; status = 'DONE'; priority = 'LOW' }
$done = curl.exe -s -b $demoJar "$api/workspaces/$wsA/projects/$projectA1/tasks?status=DONE" |
  ConvertFrom-Json
"status filter -> titles: $(($done.data.tasks | ForEach-Object { $_.title }) -join ', ')"
```

Expected codes in order: `200`, `201`, `403`, `404`, `404`, `400`, `400`, `401`, then
`deletedAt set: True; list 3 -> 2`, `404`, `404`, `409`, `409`, `409`, and finally a status filter
that returns only `QA M7 done`.

The JSON is piped through `ConvertTo-Json` because Windows PowerShell 5.1 mangles embedded double
quotes passed directly to a native command.

## Accessibility checks

- Tab through the filters, create form and task cards in order; focus is visible.
- Every filter and form field has a visible label; hints and errors are associated with their inputs.
- The three filter selects change the list without a mouse.
- Inline status and priority selects have distinct labels per task, not three identical "Status"
  fields with no context.
- Delete confirmation is reachable and cancellable by keyboard; the confirm button names the action.
- Error messages use `role="alert"` and are not duplicated elsewhere.
- Status and overdue badges always include text; colour is not the only signal.
- A task title is a heading, so screen-reader heading navigation lists the tasks.

## Cleanup

```powershell
'DELETE FROM "Workspace" WHERE name LIKE ''QA M7%'';' |
  docker compose exec -T db psql -U worknest -d worknest
Remove-Item (Join-Path $env:TEMP 'worknest-demo.cookies.txt') -ErrorAction SilentlyContinue
Remove-Item (Join-Path $env:TEMP 'worknest-teammate.cookies.txt') -ErrorAction SilentlyContinue
```

Tasks cascade when their project is deleted, and projects cascade when their workspace is deleted, so
removing the `QA M7 …` workspaces removes the test projects and tasks too.

## Known gaps / SKIPs

- SKIP: full task editing UI. Title, description, due date and assignee can be changed through
  `PATCH`, but the page only ships inline status/priority. This is a documented deferral.
- SKIP: pagination and search. The API caps a page at 100 tasks and has no search parameter; the UI
  has no pager.
- SKIP: concurrent updates. Two people editing the same task is last-write-wins; the guide does not
  race two requests because the service has no version check to test.
- Not covered: comments, attachments, notifications, drag-and-drop boards.

## Evidence log

| Date       | Commit  | Tester       | Cases run  | Result      | Notes                                                                                                                                    |
| ---------- | ------- | ------------ | ---------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-02 | pending | orchestrator | API checks | PASS        | `200/201/403/404/404/400/400/401`; soft delete removed the task from the list; archived mutations `409`; `DONE` filter returned one task |
| 2026-12-02 | pending | —            | 0/21 UI    | NOT RUN yet | User runs the browser pass after sign-off                                                                                                |
