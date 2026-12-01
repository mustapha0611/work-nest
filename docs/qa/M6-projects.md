# QA: M6 Projects

**Milestone:** M6
**Status:** ready for testing
**Related spec:** `docs/specs/SPEC-002-projects/`
**Last updated:** 2026-12-01

## Scope

This guide covers the project API and the Angular projects section: listing, the status filter,
create, archive, restore, project detail, role visibility and the refusal paths the UI hides. It does
not re-test M5 membership rules except where a project request depends on them.

Automated coverage: `backend/src/test/db/projects.db.test.ts`, `project.service.spec.ts`,
`project-list-section.spec.ts` and `project-detail-page.spec.ts`. This guide is the manual path a
person actually takes, not a replacement for those tests.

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

| Account or value          | How it is created                      | Use                                  |
| ------------------------- | -------------------------------------- | ------------------------------------ |
| `demo@worknest.local`     | `npm run db:seed -w backend`           | `OWNER` of the test workspaces       |
| `teammate@worknest.local` | `npm run db:seed -w backend`           | Added as `MEMBER` to workspace A     |
| `QA M6 …` workspaces      | Created in the UI or by the API script | Isolate the guide from existing data |
| `QA M6 …` projects        | Created in the UI or by the API script | Project cases                        |

## Cases

| ID     | Area           | Steps                                                        | Expected result                                                                     | Result  |
| ------ | -------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------- |
| QA-001 | Empty state    | Open a workspace with no projects                            | **Projects** heading; **No active projects yet.**; create form visible to the owner | NOT RUN |
| QA-002 | Create         | Enter a name and description; submit                         | Project appears at the top of the active list; form resets; badge **Active**        | NOT RUN |
| QA-003 | Validation     | Submit a one-character name                                  | Inline **Use at least 2 characters.**; no request sent                              | NOT RUN |
| QA-004 | Validation     | Submit an 81-character name                                  | Inline **Use at most 80 characters.**; no request sent                              | NOT RUN |
| QA-005 | Validation     | Enter a 501-character description; submit                    | Inline **Use at most 500 characters.**; no request sent                             | NOT RUN |
| QA-006 | Optional field | Create a project with no description                         | Project appears without a description line                                          | NOT RUN |
| QA-007 | Detail         | Click a project name                                         | Detail page shows name, **Active**, description, created and updated dates          | NOT RUN |
| QA-008 | Detail back    | Click **← Back to workspace**                                | Returns to the same workspace detail page                                           | NOT RUN |
| QA-009 | Filter         | Switch **Show** to **Archived**                              | Only archived projects; or **No archived projects.**                                | NOT RUN |
| QA-010 | Filter         | Switch **Show** to **All**                                   | Active and archived projects together                                               | NOT RUN |
| QA-011 | Archive        | Click **Archive**; confirm                                   | Project leaves the active list; appears under **Archived**; badge **Archived**      | NOT RUN |
| QA-012 | Archive cancel | Click **Archive**, then **Cancel**                           | Nothing changes                                                                     | NOT RUN |
| QA-013 | Restore        | Under **Archived**, click **Restore**; confirm               | Project returns to the active list                                                  | NOT RUN |
| QA-014 | Idempotent     | Archive an already archived project via the API (API checks) | Second call returns `200` and the same `archivedAt`                                 | NOT RUN |
| QA-015 | MEMBER view    | Sign out; sign in as the teammate; open workspace A          | Projects list and filter are visible; no create form; no Archive/Restore buttons    | NOT RUN |
| QA-016 | MEMBER read    | As the teammate, open a project detail                       | Detail loads read-only                                                              | NOT RUN |
| QA-017 | API refusal    | As the teammate, create a project via the API script         | `403 FORBIDDEN`; no row created                                                     | NOT RUN |
| QA-018 | Non-member     | As the teammate, open workspace B (not a member)             | **Workspace unavailable**; no project data                                          | NOT RUN |
| QA-019 | Cross-tenant   | Request a project from workspace B through workspace A       | `404 PROJECT_NOT_FOUND`                                                             | NOT RUN |
| QA-020 | Session        | Sign out; request the project list                           | `401 UNAUTHENTICATED`                                                               | NOT RUN |
| QA-021 | Error state    | Stop the API; open the workspace                             | Projects section shows an error with **Try again**; restart the API and retry works | NOT RUN |
| QA-022 | Mobile         | Narrow the window to 360px                                   | Cards stack, filter and buttons stay reachable without horizontal scrolling         | NOT RUN |

## API checks

These cover refusals the UI hides on purpose. Run from the repository root while `npm run dev` is
running. The script creates two workspaces: A (teammate is a member) and B (teammate is not), plus one
project in each.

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

$wsA = NewWorkspace 'QA M6 API A'
$wsB = NewWorkspace 'QA M6 API B'
$projectA = NewProject $wsA 'QA M6 Project A'
$projectB = NewProject $wsB 'QA M6 Project B'

@{ email = 'teammate@worknest.local'; role = 'MEMBER' } | ConvertTo-Json -Compress |
  curl.exe -s -o NUL -b $demoJar -H 'Content-Type: application/json' --data-binary '@-' `
    "$api/workspaces/$wsA/members"

function Status($label, $curlArgs) {
  $code = & curl.exe -s -o NUL -w '%{http_code}' @curlArgs
  "$label -> $code"
}

function StatusJson($label, $jar, $url, $payload) {
  $json = $payload | ConvertTo-Json -Compress
  $code = $json | curl.exe -s -o NUL -w '%{http_code}' -b $jar -H 'Content-Type: application/json' --data-binary '@-' $url
  "$label -> $code"
}

Status 'member lists A (expect 200)' `
  @('-b', $mateJar, "$api/workspaces/$wsA/projects")
StatusJson 'member creates in A (expect 403)' `
  $mateJar "$api/workspaces/$wsA/projects" @{ name = 'QA M6 Denied' }
Status 'non-member reads B (expect 404)' `
  @('-b', $mateJar, "$api/workspaces/$wsB/projects")
Status 'cross-workspace project via A (expect 404)' `
  @('-b', $demoJar, "$api/workspaces/$wsA/projects/$projectB")
StatusJson 'invalid name (expect 400)' `
  $demoJar "$api/workspaces/$wsA/projects" @{ name = 'x' }
Status 'no session lists projects (expect 401)' `
  @("$api/workspaces/$wsA/projects")

$archive1 = curl.exe -s -b $demoJar -X POST "$api/workspaces/$wsA/projects/$projectA/archive"
$archive2 = curl.exe -s -b $demoJar -X POST "$api/workspaces/$wsA/projects/$projectA/archive"
$first = ($archive1 | ConvertFrom-Json).data.project
$second = ($archive2 | ConvertFrom-Json).data.project
"archive twice -> $($first.status), same archivedAt: $($first.archivedAt -eq $second.archivedAt)"

$restored = curl.exe -s -b $demoJar -X POST "$api/workspaces/$wsA/projects/$projectA/restore" |
  ConvertFrom-Json
"restore -> $($restored.data.project.status), archivedAt: $($restored.data.project.archivedAt)"
```

Expected codes: `200`, `403`, `404`, `404`, `400`, `401`, then `ARCHIVED` with `same archivedAt: True`
and `ACTIVE` with an empty `archivedAt`.

The JSON is piped through `ConvertTo-Json` because Windows PowerShell 5.1 mangles embedded double
quotes passed directly to a native command.

## Accessibility checks

- Tab through the filter, create form, project links and action buttons in order; focus is visible.
- Every field has a visible label; the name and description hints are associated with their inputs.
- The filter select is reachable and changes the list without a mouse.
- Error messages use `role="alert"` and are not duplicated elsewhere.
- The status badge always includes text; colour is not the only signal.
- A project link has a name that makes sense out of context.

## Cleanup

```powershell
'DELETE FROM "Workspace" WHERE name LIKE ''QA M6%'';' |
  docker compose exec -T db psql -U worknest -d worknest
Remove-Item (Join-Path $env:TEMP 'worknest-demo.cookies.txt') -ErrorAction SilentlyContinue
Remove-Item (Join-Path $env:TEMP 'worknest-teammate.cookies.txt') -ErrorAction SilentlyContinue
```

Projects cascade when their workspace is deleted, so deleting the `QA M6 …` workspaces removes the
test projects too.

## Known gaps / SKIPs

- SKIP: pagination. The API caps a page at 100 projects and the UI has no pager; this is a documented
  deferral, not a defect.
- SKIP: concurrent archive/restore. The actions are idempotent, but the guide does not race two
  requests; the service has no lock to test.
- Not covered: task behaviour. Tasks do not exist yet.

## Evidence log

| Date       | Commit  | Tester       | Cases run  | Result      | Notes                                                     |
| ---------- | ------- | ------------ | ---------- | ----------- | --------------------------------------------------------- |
| 2026-12-01 | pending | orchestrator | API checks | PASS        | `200/403/404/404/400/401`; archive idempotent; restore OK |
| 2026-12-01 | pending | —            | 0/22 UI    | NOT RUN yet | User runs the browser pass after sign-off                 |
