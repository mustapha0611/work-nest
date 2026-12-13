# SPEC-008: Browser end-to-end tests and continuous integration

**Status:** Awaiting approval
**Created:** 2026-12-12
**Owner:** orchestrator

## Problem

WorkNest has unit tests and database integration tests, but no test drives the real browser. The M10
and M11 QA guides both leave sign-in, cookies, guard redirects and role-dependent UI as `NOT RUN`,
because a human needs a browser and a certificate or a second instance to check them. Nothing runs the
existing quality gate automatically either: every command is remembered, not enforced.

That leaves three risks:

1. A frontend change can break the real path (cookie stored, guard redirect, reload, sign-out) while
   every unit test stays green.
2. A backend authorization change can leave the UI showing a control that the API now refuses, and
   only a person clicking through would notice.
3. A regression can merge because `npm test` was not run, and the repository has no record of which
   commit passed.

## Scope

### In scope

- Playwright with Chromium driving the real Angular app, Express API and PostgreSQL.
- A dedicated `worknest_e2e_test` database, created, migrated, reset and seeded by a script that
  refuses any database whose name does not end in `_test`.
- Browser journeys for authentication, workspaces, projects, tasks, authorization refusals and a
  keyboard-only sign-in.
- Saved authentication state per role so the sign-in rate limiter is not exercised by every test.
- A GitHub Actions workflow that runs format, typecheck, lint, unit tests, database tests, build and
  the E2E suite, and uploads the Playwright report when a job fails.
- Docs: ADR 0012, `docs/testing.md`, learning note 14 with exercises, an M12 QA guide, and updates to
  the README, architecture and roadmap.

### Out of scope

- Firefox and WebKit. Chromium first; other engines need a browser-specific bug or a stated
  cross-browser requirement.
- Automated accessibility scanning (axe), visual regression screenshots, and performance budgets in
  CI. Keyboard behavior is covered manually in Playwright, not by an audit engine.
- Testing the production image's `Secure` cookie over HTTPS. That remains a TLS deployment case in
  the QA guide; E2E runs the development cookie over HTTP by design.
- New application features, API changes, schema changes or migrations.
- Hosted CI providers other than GitHub Actions.

## Iron rules

1. E2E never touches the development or integration database. The database name must end in `_test`,
   and the setup script must fail loudly otherwise.
2. Tests create their own uniquely named data and do not depend on another test's leftovers.
3. Authorization is asserted at the API boundary, not only by a missing button.
4. The sign-in limiter is respected: one login per role, reused through `storageState`, not one login
   per test.
5. No retries hide a failure. A flaky test is fixed or reported, not retried into a pass.
6. No new dependency beyond `@playwright/test`, which was explicitly approved for this milestone.
7. CI must run the same commands a developer can run locally; a CI-only script that cannot be
   reproduced is not evidence.
8. A workflow that has not executed on GitHub is `NOT RUN`, never described as passing.

## Phases

| Phase | Goal                                                                               | Files                                                                                                          | Status    |
| ----- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------- |
| 1     | E2E foundation: isolated database, server orchestration, smoke journey             | `playwright.config.ts`, `e2e/`, `backend/scripts/e2e-db.ts`, `frontend/proxy.e2e.conf.json`, workspace scripts | validated |
| 2     | Browser journeys for auth, workspaces, projects, tasks, authorization and keyboard | `e2e/*.spec.ts`, `e2e/support/`, role storage states                                                           | validated |
| 3     | GitHub Actions pipeline with PostgreSQL, artifacts and local parity                | `.github/workflows/ci.yml`                                                                                     | validated |
| 4     | Documentation, ADR, learning note, QA guide and final validation                   | `docs/decisions/0012-*`, `docs/testing.md`, `docs/learning/14-*`, `docs/qa/M12-*`, README and architecture     | validated |

## Validation

Every command in the orchestration skill's "Validation commands" list, in that order. Add:

```text
npm run test:db -w backend
npm run e2e
```

`npm run e2e` must create and reset the E2E database, start both servers, run Chromium, and exit
non-zero on any failure. The GitHub Actions run is verified separately: if it cannot be observed, it
is recorded as `NOT RUN` with the reason.

## Decisions and open questions

- **Chromium only.** More engines cost CI time without a demonstrated need.
- **One worker.** The app has a per-address sign-in limit and tests mutate a shared database. One
  worker plus saved storage state keeps runs deterministic; raising it requires per-worker accounts
  and independent data.
- **Development cookie, not production.** Production cookies are `Secure`; the local stack is HTTP.
  E2E proves the browser path in development mode and leaves the TLS cookie path to the deployment
  QA case.
- **Resolved:** the CI run needs no repository secret. It uses only the automatic `GITHUB_TOKEN`
  (`contents: read`) and job-scoped service credentials. Run `49109754437` passed all three jobs.
