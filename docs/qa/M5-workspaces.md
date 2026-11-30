# QA: M5 workspaces, membership and roles

**Milestone:** M5
**Status:** ready for testing
**Related spec:** [`docs/specs/SPEC-001-workspace-membership-roles/`](../specs/SPEC-001-workspace-membership-roles/)
**Last updated:** 2026-11-30

This is the manual companion to the automated suite. The 106 frontend tests and 69 database tests
cover the states in isolation; this guide checks that a person can move through them in a real
browser, with real cookies and two accounts.

## Scope

Covered: sign-in redirect, workspace list and create form, workspace detail, members panel, role
rules, last-owner rule, tenant boundary, session boundary, error copy, and basic accessibility.

Not covered: registration (does not exist), invitations (deferred), projects and tasks (M6+), and
concurrent owner changes (documented limitation in ADR 0008).

## Prerequisites

- Node.js `24.15.0` (`nvm use 24.15.0`) and npm `>=11`
- Docker Desktop with the PostgreSQL container healthy
- `backend/.env` created from `.env.example` (or the documented defaults)
- Ports `3000` and `4200` free

## Setup

```powershell
docker compose up -d --wait
npm run db:seed -w backend
npm run dev
```

Expected seed output:

```text
Seeded demo@worknest.local (password: worknest-demo). Local development only.
Seeded teammate@worknest.local (password: worknest-teammate). Local development only.
```

Open `http://localhost:4200`. Use a private window so an old session cannot mask the redirect.

## Test data

| Account or value                                | How it is created                      | Use                                     |
| ----------------------------------------------- | -------------------------------------- | --------------------------------------- |
| `demo@worknest.local` / `worknest-demo`         | `npm run db:seed -w backend`           | Creates workspaces; starts as `OWNER`   |
| `teammate@worknest.local` / `worknest-teammate` | `npm run db:seed -w backend`           | Added as `MEMBER`, promoted and demoted |
| Workspace names                                 | Created in the guide, prefixed `QA M5` | Easy to find and clean up               |

## Cases

Run them in order; later cases reuse the workspace and accounts from earlier ones.

| ID       | Area               | Steps                                                                                  | Expected result                                                                                                                        | Result  |
| -------- | ------------------ | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| QA-M5-01 | Session boundary   | Open `http://localhost:4200/` with no session                                          | Redirected to `/login`; no workspace content is rendered                                                                               | NOT RUN |
| QA-M5-02 | Sign in            | Sign in as `demo@worknest.local`                                                       | Lands on **Your workspaces**; header shows the display name and **Sign out**                                                           | NOT RUN |
| QA-M5-03 | Empty state        | Look at the list before creating anything                                              | **No workspaces yet. Create your first one.**                                                                                          | NOT RUN |
| QA-M5-04 | Create validation  | Submit an empty name, then a one-character name, then 81 characters                    | Field error **Enter a workspace name (2 to 80 characters).**; no request is sent                                                       | NOT RUN |
| QA-M5-05 | Create success     | Create `QA M5 <today>`                                                                 | Row appears with **Owner** badge and **1 member**; detail opens with the generated slug                                                | NOT RUN |
| QA-M5-06 | Sole owner         | On the new detail page                                                                 | Hint **You are the only owner…**; **Leave workspace** is hidden; **Add a member** is shown                                             | NOT RUN |
| QA-M5-07 | Deep link          | Copy `/workspaces/<id>`, then press F5                                                 | Detail reloads after the session check; no redirect to login                                                                           | NOT RUN |
| QA-M5-08 | Add member         | Add `teammate@worknest.local` as **Member**                                            | Row appears; count becomes **2 members**; **Leave workspace** appears for the owner                                                    | NOT RUN |
| QA-M5-09 | Add member errors  | Add the same email again; then add `nobody@worknest.local`; then submit `not-an-email` | **That account is already a member of this workspace.** / **No active account matches that email.** / **Enter a valid email address.** | NOT RUN |
| QA-M5-10 | Promote            | Change the teammate's role select from **Member** to **Admin**                         | Badge changes to **Admin**; the owner's own row has no role select                                                                     | NOT RUN |
| QA-M5-11 | ADMIN view         | Sign out; sign in as the teammate; open the workspace                                  | Badge **Admin**; **Add a member** is shown; role options for the owner are absent; the owner row shows **—** for actions               | NOT RUN |
| QA-M5-12 | ADMIN grant limit  | In the add form, open the **Role** select                                              | Only **Member** is offered; an `ADMIN` cannot create another `ADMIN`                                                                   | NOT RUN |
| QA-M5-13 | MEMBER view        | Sign back in as demo; demote the teammate to **Member**; sign in as the teammate       | Badge **Member**; no **Add a member** form; no role selects or **Remove** buttons; **Leave workspace** is shown                        | NOT RUN |
| QA-M5-14 | Leave              | As the teammate, choose **Leave workspace**, then **Confirm leave**                    | Returns to the list; the workspace is gone from the teammate's list                                                                    | NOT RUN |
| QA-M5-15 | Tenant boundary    | While signed in as the teammate, open the workspace URL directly                       | **Workspace unavailable** with a generic message, no **Try again**, and a working **← Back to workspaces** link                        | NOT RUN |
| QA-M5-16 | Remove member      | As demo, add the teammate again, then use **Remove** → **Confirm remove**              | Row disappears; count returns to **1 member**; the two-step label is visible before the write                                          | NOT RUN |
| QA-M5-17 | Cookie boundary    | In DevTools → Application → Cookies, inspect `wn_session`                              | `HttpOnly` is set; `document.cookie` in the console does not contain the token                                                         | NOT RUN |
| QA-M5-18 | Sign out           | Use **Sign out**, then open the workspace URL directly                                 | Redirected to `/login`; the back button does not restore the detail                                                                    | NOT RUN |
| QA-M5-19 | Diagnostics        | Sign in and open `/status`                                                             | Reports the API as reachable; no error state                                                                                           | NOT RUN |
| QA-M5-20 | Keyboard and focus | Complete create, add-member and role-change flows with the keyboard only               | Every control is reachable in order, labels are announced, focus is visible, errors appear as alerts                                   | NOT RUN |

## API checks

These cover refusals the UI hides on purpose. Run them from the repository root while `npm run dev`
is running. The script creates two workspaces: A (teammate is a member) and B (teammate is not).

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

$demoId = (curl.exe -s -b $demoJar "$api/auth/me" | ConvertFrom-Json).data.user.id

function NewWorkspace($name) {
  $response = @{ name = $name } | ConvertTo-Json -Compress |
    curl.exe -s -b $demoJar -H 'Content-Type: application/json' --data-binary '@-' "$api/workspaces"
  ($response | ConvertFrom-Json).data.workspace.id
}

$wsA = NewWorkspace 'QA M5 API A'
$wsB = NewWorkspace 'QA M5 API B'

@{ email = 'teammate@worknest.local'; role = 'MEMBER' } | ConvertTo-Json -Compress |
  curl.exe -s -o NUL -b $demoJar -H 'Content-Type: application/json' --data-binary '@-' "$api/workspaces/$wsA/members"

function Status($label, $curlArgs) {
  $code = & curl.exe -s -o NUL -w '%{http_code}' @curlArgs
  "$label -> $code"
}

function StatusJson($label, $jar, $url, $payload) {
  $json = $payload | ConvertTo-Json -Compress
  $code = $json | curl.exe -s -o NUL -w '%{http_code}' -b $jar -H 'Content-Type: application/json' --data-binary '@-' $url
  "$label -> $code"
}

Status 'teammate reads A (member)' `
  @('-b', $mateJar, "$api/workspaces/$wsA")
Status 'teammate reads B (non-member, expect 404)' `
  @('-b', $mateJar, "$api/workspaces/$wsB")
StatusJson 'teammate adds a member in A (MEMBER, expect 403)' `
  $mateJar "$api/workspaces/$wsA/members" @{ email = 'demo@worknest.local' }
Status 'sole owner leaves B (expect 409 LAST_OWNER)' `
  @('-b', $demoJar, '-X', 'DELETE', "$api/workspaces/$wsB/members/$demoId")
Status 'no session lists workspaces (expect 401)' `
  @("$api/workspaces")
Status 'malformed id (expect 400)' `
  @('-b', $demoJar, "$api/workspaces/not-a-uuid")
```

Expected codes: `200`, `404`, `403`, `409`, `401`, `400`.

The JSON is piped through `ConvertTo-Json` instead of being written inline: Windows PowerShell 5.1
mangles embedded double quotes when they are passed directly to a native command. To read the error
body as well as the status, replace `-o NUL` with `-o -` in `Status` and pipe the output through
`ConvertFrom-Json`.

## Accessibility checks

- Tab through the create form and the members table; the table's scroll region is focusable.
- Every input has a visible label; the role selects include the member name in their label.
- Error messages use `role="alert"`; loading messages use a polite live region.
- Focus is visible on buttons, links, inputs and the scrollable table region.
- Colour is not the only signal for role or error state.

## Cleanup

The app has no workspace delete endpoint on purpose, so remove QA data directly:

```powershell
'DELETE FROM "Workspace" WHERE name LIKE ''QA M5%'';' |
  docker compose exec -T db psql -U worknest -d worknest
Remove-Item (Join-Path $env:TEMP 'worknest-demo.cookies.txt') -ErrorAction SilentlyContinue
Remove-Item (Join-Path $env:TEMP 'worknest-teammate.cookies.txt') -ErrorAction SilentlyContinue
```

Memberships and projects cascade from the workspace row.

## Known gaps / SKIPs

- SKIP: concurrent owner changes. The count-then-write guard is not atomic under true concurrency;
  the limitation is recorded in [ADR 0008](../decisions/0008-workspace-tenancy-and-roles.md).
- SKIP: invitation and registration flows. Neither exists in M5.
- SKIP: the `SLUG_TAKEN` ceiling after five attempts. It is documented but not reachable from a
  manual test without seeding colliding slugs.
- Not covered: optimistic role-change rollback. It needs a request to fail mid-flight; the frontend
  spec covers it, and stopping the API during a role change is the manual equivalent.

## Evidence log

| Date       | Commit  | Tester       | Cases run  | Result      | Notes                                                |
| ---------- | ------- | ------------ | ---------- | ----------- | ---------------------------------------------------- |
| 2026-11-30 | pending | orchestrator | API checks | PASS        | `200, 404, 403, 409, 401, 400`; test data cleaned up |
| 2026-11-30 | pending | —            | 0/20 UI    | NOT RUN yet | User runs the browser pass after sign-off            |
