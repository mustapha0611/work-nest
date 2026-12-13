# QA: M12 browser end-to-end tests and CI

**Milestone:** M12
**Status:** passed with gaps
**Related spec:** `docs/specs/SPEC-008-e2e-and-ci/`
**Last updated:** 2026-12-13

## Scope

This guide verifies the M12 delivery itself, not the product features it drives:

- the local Chromium suite runs and resets its own database;
- the `_test` name guard refuses the development database;
- the GitHub Actions workflow actually executes and passes;
- the paths that remain manual are named instead of implied.

The product journeys (auth, workspaces, projects, tasks, authorization, keyboard) are automated in
`e2e/`. Clicking through them by hand is covered by the earlier M4–M9 guides and is not repeated here.

## Prerequisites

- Node.js 24.15 from `.nvmrc` and npm 11.
- Docker Desktop running (`docker compose up -d --wait`).
- Dependencies installed with `npm ci` and the Prisma client generated.
- No Playwright storage state is required up front; the setup project creates it.
- `backend/.env` is **not** required for E2E. The scripts pass their own database URL. It is required
  for the development API and for `npm run test:db`.

## Setup

```powershell
npm ci
npm run db:generate -w backend
docker compose up -d --wait
npx playwright install chromium
npm run e2e:db
```

Expected: the script prints `Database worknest_e2e_test already exists` (or creates it), applies
migrations, truncates application tables, seeds both accounts, and ends with `E2E database ready.`

## Test data

| Account or value          | How it is created                   | Use                                 |
| ------------------------- | ----------------------------------- | ----------------------------------- |
| `demo@worknest.local`     | `npm run e2e:db` (development seed) | owner/admin journeys                |
| `worknest-demo`           | same                                | password for the demo account       |
| `teammate@worknest.local` | same                                | member and non-member authorization |
| `worknest-teammate`       | same                                | password for the teammate account   |
| `worknest_e2e_test`       | `backend/scripts/e2e-db.ts`         | disposable database for the suite   |

Every journey creates uniquely named workspaces, projects and tasks. Nothing here should be reused as
development data.

## Cases

| ID     | Area           | Steps                                                                                                                                    | Expected result                                                                                 | Result  |
| ------ | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------- |
| QA-001 | Local gate     | Run `npm ci`, `npm run db:generate -w backend`, `format:check`, `typecheck`, `lint`, `npm test`, `test:db`, `build`, `e2e` in that order | Every command exits 0; E2E reports 18 passed; no retry is attempted.                            | PASS    |
| QA-002 | Data isolation | Run `npm run e2e` twice in a row; list workspaces after each run                                                                         | Each run resets `worknest_e2e_test`; unique names mean no duplicate-name failure.               | PASS    |
| QA-003 | Name guard     | `$env:E2E_DATABASE_URL='postgresql://worknest:worknest_dev_only@localhost:5432/worknest?schema=public'; npm run e2e:db`                  | Exit 1 before connecting; message names `worknest` and says only `_test` databases are allowed. | PASS    |
| QA-004 | Failure report | Temporarily break one assertion, run `npm run e2e`, open `playwright-report/index.html`, then revert                                     | The failing test has a screenshot and a trace; the trace shows the request and response.        | NOT RUN |
| QA-005 | CI green       | `gh run view 49109754437 --json conclusion,jobs`                                                                                         | `success`; Quality, Database tests and Browser E2E all `success`.                               | PASS    |
| QA-006 | CI artifacts   | Open a failed Browser E2E run and download `playwright-report`                                                                           | Artifact exists only for a failed job and is retained for seven days.                           | NOT RUN |
| QA-007 | HTTPS cookie   | Deploy the production stack behind TLS, sign in, inspect the cookie                                                                      | Cookie has `Secure`, `HttpOnly`, `SameSite=Lax`; sign-in works over HTTPS.                      | NOT RUN |
| QA-008 | Other engines  | `npx playwright test --project=firefox` (engine is not installed)                                                                        | Not configured; the command does not represent a passing check.                                 | NOT RUN |
| QA-009 | Accessibility  | Run an axe scan on login, workspace and project pages                                                                                    | No critical violations.                                                                         | NOT RUN |
| QA-010 | Visual         | Capture baseline screenshots and compare a second run                                                                                    | No unintended visual diff.                                                                      | NOT RUN |
| QA-011 | Performance    | Run the load baseline against the E2E stack and enforce a budget in CI                                                                   | Recorded p95 stays under the chosen budget.                                                     | NOT RUN |
| QA-012 | Keyboard       | Run `npx playwright test e2e/keyboard.spec.ts`                                                                                           | Tab order, visible focus ring and Enter-to-submit pass.                                         | PASS    |
| QA-013 | Screen reader  | Complete sign-in and a project create with a screen reader                                                                               | Every control has an announced name; focus order is understandable.                             | NOT RUN |
| QA-014 | Images         | Build `compose.prod.yaml`, inspect the API image                                                                                         | No Prisma CLI in the runtime image; app starts and health is green.                             | NOT RUN |
| QA-015 | Branch rules   | Mark Quality, Database and Browser E2E as required checks in GitHub branch protection                                                    | A pull request with a failing job cannot merge.                                                 | NOT RUN |

## API checks

The suite already asserts `401`, `403 FORBIDDEN` for a member, and `404 WORKSPACE_NOT_FOUND` for a
non-member. For a human spot check with the development stack:

```powershell
# No cookie: the protected list is refused.
Invoke-WebRequest http://localhost:3000/api/workspaces -SkipHttpErrorCheck | Select-Object StatusCode

# Sign in, keep the cookie, then list.
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Invoke-RestMethod http://localhost:3000/api/auth/login -Method Post -WebSession $session `
  -ContentType 'application/json' -Body '{"email":"demo@worknest.local","password":"worknest-demo"}'
Invoke-RestMethod http://localhost:3000/api/workspaces -WebSession $session
```

Expected: the first request is `401`; the second sequence returns the demo workspaces. This is a spot
check, not a replacement for the automated authorization journeys.

## Accessibility checks

- Keyboard-only: the automated `e2e/keyboard.spec.ts` covers Tab order, a computed visible focus ring
  and Enter-to-submit.
- Screen reader: not automated and `NOT RUN`. The E2E suite asserts roles and accessible names through
  Playwright locators, which is not the same as a screen-reader session.

## Cleanup

The suite reseeds its database on the next run. To remove it entirely:

```powershell
docker compose exec db psql -U worknest -d postgres -c 'DROP DATABASE IF EXISTS worknest_e2e_test'
```

Do not drop `worknest` or `worknest_test` unless you mean to remove development or integration data.

## Known gaps / SKIPs

- **SKIP — Firefox and WebKit.** Not installed, not run. Chromium proves the seams; another engine
  needs a browser-specific defect or a stated cross-browser requirement.
- **SKIP — production `Secure` cookie over HTTPS.** E2E runs `NODE_ENV=test` over HTTP; TLS is an edge
  deployment concern and remains manual (QA-007).
- **SKIP — axe, visual regression, performance budgets in CI.** Out of scope for M12 (QA-009–011).
- **SKIP — production Docker images.** Covered by the M11 guide; the CI quality job builds the apps
  but does not build or scan the images (QA-014).
- **SKIP — branch protection.** A repository setting, not a workflow file; QA-015.
- **SKIP — CI failure artifact observation.** The two failed runs stopped before Chromium, so no
  browser report was produced; QA-006 stays unrun until a real browser failure occurs.

## Evidence log

| Date       | Commit           | Tester       | Cases run       | Result           | Notes                                                                                                                                                               |
| ---------- | ---------------- | ------------ | --------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-13 | `76e299f` + docs | orchestrator | QA-001,2,3,5,12 | passed with gaps | Gate all exit 0: backend 81/9, frontend 170/20, DB 143/6, E2E 18 at 50.1 s and 48.6 s; guard exit 1; CI runs 49109754437 and 49111312015 (`main`) all jobs success. |
