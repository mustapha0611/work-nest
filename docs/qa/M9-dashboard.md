# QA: M9 Workspace dashboard

**Milestone:** M9
**Status:** ready for testing
**Related spec:** `docs/specs/SPEC-005-dashboard/`
**Last updated:** 2026-12-11

## Scope

This guide covers the dashboard at the top of a workspace page: the active/archived project counts,
the to-do/in-progress/done/overdue task counts, and the five most recent live tasks with links into
their projects.

It does not re-test project or task CRUD except where a change should move a dashboard number. It
does not cover a standalone `/dashboard` route, charts, trends, per-member workload or customisable
widgets; those are out of scope in SPEC-005.

Automated coverage: `backend/src/test/db/dashboard.db.test.ts`, `dashboard-section.spec.ts` and the
workspace detail page spec. This guide is the manual path a person takes.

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

## Test data

| Account or value          | How it is created                   | Use                                      |
| ------------------------- | ----------------------------------- | ---------------------------------------- |
| `demo@worknest.local`     | `npm run db:seed -w backend`        | `OWNER`; creates projects and tasks      |
| `teammate@worknest.local` | `npm run db:seed -w backend`        | `MEMBER` view; non-member refusal checks |
| `QA M9 …` workspaces      | Created by the API script or the UI | Isolate the guide from existing data     |
| One archived project      | Archive a project in the UI         | Archived-task exclusion checks           |
| Six or more tasks         | Create through the UI or API        | Recent-list limit and ordering checks    |

## Cases

| ID     | Area            | Steps                                                            | Expected result                                                                                                  | Result  |
| ------ | --------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------- |
| QA-001 | Overview        | Open a workspace with projects and tasks                         | **Overview** shows active and archived project counts, then to-do, in-progress, done and overdue task counts     | NOT RUN |
| QA-002 | Live counts     | In an active project, create a task                              | Returning to the workspace shows to-do +1 and the new task in **Recent tasks**                                   | NOT RUN |
| QA-003 | Live counts     | Change a task to **Done**                                        | To-do decreases, done increases, and the task is no longer overdue                                               | NOT RUN |
| QA-004 | Overdue         | Create a non-done task with yesterday's due date                 | The overdue count increases by one and the row shows a danger **Overdue** badge                                  | NOT RUN |
| QA-005 | Overdue         | Create a done task with yesterday's due date                     | It counts as done, not overdue, and its row shows no **Overdue** badge                                           | NOT RUN |
| QA-006 | Overdue         | Create a non-done task due today                                 | It is not overdue; the UTC day boundary treats today as still on time                                            | NOT RUN |
| QA-007 | Archived scope  | Create a task in a project, then archive the project             | Archived projects +1, active projects −1; the task leaves to-do and **Recent tasks**                             | NOT RUN |
| QA-008 | Deleted scope   | Soft-delete a task                                               | The task leaves its status count and **Recent tasks**                                                            | NOT RUN |
| QA-009 | Recent limit    | Create six or more tasks in active projects                      | **Recent tasks** shows exactly five, newest first                                                                | NOT RUN |
| QA-010 | Recent content  | Inspect a recent row                                             | It shows title, project name, status badge, priority, due date when set, and assignee or **Unassigned**          | NOT RUN |
| QA-011 | Recent link     | Click a recent task's title                                      | The project detail page for that task's project opens                                                            | NOT RUN |
| QA-012 | Empty workspace | Create a fresh workspace and open it                             | Counts are all `0` and **Recent tasks** says **No tasks in active projects yet.**                                | NOT RUN |
| QA-013 | Loading         | Throttle the network and reload a workspace                      | **Loading dashboard…** is announced politely until the request finishes                                          | NOT RUN |
| QA-014 | Error           | Stop the API, reload a workspace, then restart the API and retry | The dashboard shows an error with **Try again**; retrying renders the data                                       | NOT RUN |
| QA-015 | Cross-workspace | Give two workspaces different counts and switch between them     | Each dashboard shows only its own workspace's numbers and tasks                                                  | NOT RUN |
| QA-016 | MEMBER view     | Sign in as a `MEMBER` and open the workspace                     | The dashboard renders read-only, with no create, edit or delete controls                                         | NOT RUN |
| QA-017 | Accessibility   | Tab through the dashboard                                        | **Overview**, project/task groups and recent-task links are reachable with visible focus; headings are announced | NOT RUN |
| QA-018 | Mobile          | Narrow the window to 360px                                       | Stat cards wrap without horizontal scrolling and recent-task text stays readable                                 | NOT RUN |

## API checks

These run from the repository root while `npm run dev` is running. The script creates workspace A (an
active project with six tasks and an archived project with one task) and workspace B (one project with
one task), then checks the counts, overdue rule, recent order, exclusions, scope and refusals. It was
executed on 2026-12-11 with the results in the evidence log.

```powershell
$ErrorActionPreference = 'Stop'
$api = 'http://localhost:3000/api'
$demoJar = Join-Path $env:TEMP 'worknest-m9-demo.cookies.txt'
$outsiderJar = Join-Path $env:TEMP 'worknest-m9-outsider.cookies.txt'

function Login($jar, $email, $password) {
  @{ email = $email; password = $password } | ConvertTo-Json -Compress |
    curl.exe -s -o NUL -c $jar -H 'Content-Type: application/json' --data-binary '@-' "$api/auth/login"
}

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

function NewTask($workspaceId, $projectId, $body) {
  $response = $body | ConvertTo-Json -Compress |
    curl.exe -s -b $demoJar -H 'Content-Type: application/json' --data-binary '@-' `
      "$api/workspaces/$workspaceId/projects/$projectId/tasks"
  ($response | ConvertFrom-Json).data.task.id
}

function ArchiveProject($workspaceId, $projectId) {
  curl.exe -s -o NUL -b $demoJar -X POST "$api/workspaces/$workspaceId/projects/$projectId/archive"
}

function GetJson($jar, $url) {
  curl.exe -s -b $jar $url | ConvertFrom-Json
}

function Status($label, $jar, $url) {
  $code = & curl.exe -s -o NUL -w '%{http_code}' -b $jar $url
  "$label -> $code"
}

$today = [DateTime]::UtcNow.ToString('yyyy-MM-dd')
$yesterday = [DateTime]::UtcNow.AddDays(-1).ToString('yyyy-MM-dd')
$twoDaysAgo = [DateTime]::UtcNow.AddDays(-2).ToString('yyyy-MM-dd')
$threeDaysAgo = [DateTime]::UtcNow.AddDays(-3).ToString('yyyy-MM-dd')
$tomorrow = [DateTime]::UtcNow.AddDays(1).ToString('yyyy-MM-dd')

Login $demoJar 'demo@worknest.local' 'worknest-demo'
Login $outsiderJar 'teammate@worknest.local' 'worknest-teammate'

$wsA = NewWorkspace 'QA M9 API A'
$wsB = NewWorkspace 'QA M9 API B'
$activeProject = NewProject $wsA 'QA M9 Website'
$archivedProject = NewProject $wsA 'QA M9 Old work'
$otherProject = NewProject $wsB 'QA M9 Secret'

$members = GetJson $demoJar "$api/workspaces/$wsA/members"
$ownerId = ($members.data.members | Where-Object { $_.email -eq 'demo@worknest.local' }).userId

$t1 = NewTask $wsA $activeProject @{ title = 'QA M9 Todo overdue'; dueDate = $yesterday }
$t2 = NewTask $wsA $activeProject @{ title = 'QA M9 Todo due today'; dueDate = $today }
$t3 = NewTask $wsA $activeProject @{ title = 'QA M9 In progress'; status = 'IN_PROGRESS'; dueDate = $twoDaysAgo }
$t4 = NewTask $wsA $activeProject @{ title = 'QA M9 Done late'; status = 'DONE'; dueDate = $threeDaysAgo }
$t5 = NewTask $wsA $activeProject @{ title = 'QA M9 Todo future'; dueDate = $tomorrow; assigneeId = $ownerId }
$tDeleted = NewTask $wsA $activeProject @{ title = 'QA M9 Deleted newest' }
$tArchived = NewTask $wsA $archivedProject @{ title = 'QA M9 Archived newest' }
$tOther = NewTask $wsB $otherProject @{ title = 'QA M9 Other workspace' }

curl.exe -s -o NUL -b $demoJar -X DELETE "$api/workspaces/$wsA/projects/$activeProject/tasks/$tDeleted" | Out-Null
ArchiveProject $wsA $archivedProject

$dashA = (GetJson $demoJar "$api/workspaces/$wsA/dashboard").data.dashboard
$dashB = (GetJson $demoJar "$api/workspaces/$wsB/dashboard").data.dashboard

"projectCounts: active=$($dashA.projectCounts.active) archived=$($dashA.projectCounts.archived)"
"taskCounts: todo=$($dashA.taskCounts.todo) inProgress=$($dashA.taskCounts.inProgress) done=$($dashA.taskCounts.done) overdue=$($dashA.taskCounts.overdue)"
"recent titles: $((@($dashA.recentTasks) | ForEach-Object title) -join ' | ')"
"recent projects: $((@($dashA.recentTasks) | ForEach-Object projectName) -join ' | ')"
"newest assignee: $($dashA.recentTasks[0].assignee.displayName) ($($dashA.recentTasks[0].assignee.id -eq $ownerId))"
"deleted/archived/other absent: $(-not (($dashA.recentTasks | ForEach-Object title) -match 'Deleted|Archived|Other'))"
"workspace B taskCounts: todo=$($dashB.taskCounts.todo) recent=$(@($dashB.recentTasks).Count)"
"anonymous (expect 401) -> $(& curl.exe -s -o NUL -w '%{http_code}' "$api/workspaces/$wsA/dashboard")"
Status 'non-member (expect 404)' $outsiderJar "$api/workspaces/$wsA/dashboard"
Status 'malformed id (expect 400)' $demoJar "$api/workspaces/not-a-uuid/dashboard"
```

Expected output, recorded from the actual run:

```text
projectCounts: active=1 archived=1
taskCounts: todo=3 inProgress=1 done=1 overdue=2
recent titles: QA M9 Todo future | QA M9 Done late | QA M9 In progress | QA M9 Todo due today | QA M9 Todo overdue
recent projects: QA M9 Website | QA M9 Website | QA M9 Website | QA M9 Website | QA M9 Website
newest assignee: Demo User (True)
deleted/archived/other absent: True
workspace B taskCounts: todo=1 recent=1
anonymous (expect 401) -> 401
non-member (expect 404) -> 404
malformed id (expect 400) -> 400
```

What the numbers prove:

- `todo=3` counts two due-dated tasks plus the future task; the deleted task and the archived
  project's task are absent.
- `inProgress=1` and `done=1` are the non-deleted tasks in the active project.
- `overdue=2` counts the past-due to-do and in-progress tasks. The done task due three days ago, the
  task due today and the future task are not overdue.
- The five recent titles are the five live tasks, newest first. The archived project's task, the
  other workspace's task and the deleted task are absent.
- Workspace B reports only its own one task, so the scope is per workspace.

The JSON bodies are piped through `ConvertTo-Json` because Windows PowerShell 5.1 mangles embedded
double quotes passed directly to a native command.

## Accessibility checks

- The section is a labelled region via its **Overview** heading.
- Project and task groups are separate labelled sections, and each number has a text label; colour is
  never the only signal, including the danger-toned overdue card.
- **Loading dashboard…** uses `role="status"` with `aria-live="polite"`; an error uses `role="alert"`.
- Recent-task titles are real links, reachable by keyboard, with visible focus and a meaningful name.
- Empty copy is plain text, so it is not announced as an error.
- At 360px the stat cards wrap and the recent-task metadata stays readable without horizontal
  scrolling.

## Cleanup

```powershell
'DELETE FROM "Workspace" WHERE name LIKE ''QA M9%'';' |
  docker compose exec -T db psql -U worknest -d worknest
Remove-Item (Join-Path $env:TEMP 'worknest-m9-demo.cookies.txt') -ErrorAction SilentlyContinue
Remove-Item (Join-Path $env:TEMP 'worknest-m9-outsider.cookies.txt') -ErrorAction SilentlyContinue
```

Projects cascade from a workspace and tasks cascade from a project, so deleting the `QA M9 …`
workspaces removes the test rows. The script run on 2026-12-11 removed 2 workspaces and left 0.

## Known gaps / SKIPs

- SKIP: 18 UI cases. The API and automated tests ran; the browser pass is left to the user, as in M6,
  M7 and M8. None of the UI cases is claimed as passed.
- SKIP: a separate dashboard route, charts, trends, per-member workload and customisable widgets.
- SKIP: live refresh or polling. The dashboard loads when the workspace page opens; a member reloads
  the page to see another person's change.
- SKIP: caching. The aggregation is indexed and small for the current team size; a cache is a Later
  step justified by measured load.
- Not covered: comments, attachments and full task edit UI, still deferred.

## Evidence log

| Date       | Commit  | Tester       | Cases run  | Result      | Notes                                                                                                                                                                                  |
| ---------- | ------- | ------------ | ---------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-11 | pending | orchestrator | API checks | PASS        | active 1/archived 1; todo 3, in progress 1, done 1, overdue 2; five newest live tasks in order; deleted, archived and other-workspace tasks absent; `401`, `404` and `400` as expected |
| 2026-12-11 | pending | —            | 0/18 UI    | NOT RUN yet | User runs the browser pass after sign-off                                                                                                                                              |
