# Progress: SPEC-001

**Status legend:** `pending` -> `in_progress` -> `impl_done` -> `validated` -> `reviewed` ->
`awaiting_approval` -> `approved` -> `blocked`

**Cycle:** one implement -> validate -> review pass that ends in FAIL. Reset to `0/3` on approval and
on user-directed re-implementation. Three failed cycles -> `blocked`.

## Summary

| Phase | Status   | Cycles | Last agent   | Notes                                                |
| ----- | -------- | ------ | ------------ | ---------------------------------------------------- |
| 1     | approved | 1/3    | user         | approved 2026-11-11; concerns carried to 2 and 5     |
| 2     | approved | 1/3    | user         | approved 2026-11-11; 69/69 DB tests                  |
| 3     | approved | 1/3    | user         | approved 2026-11-12; 75 frontend tests               |
| 4     | approved | 0/3    | user         | approved 2026-11-12; 106 frontend tests              |
| 5     | approved | 0/3    | orchestrator | approved 2026-11-30; 69/69 DB; QA guide + API checks |

## Phase details

### Phase 1: Tenancy access layer and workspace API

**Status:** approved (user, 2026-11-11)
**Cycles:** 1/3 (one validation FAIL: `format:check`; fixed mechanically, re-validated PASS)
**Last updated:** 2026-11-11

#### Implementation

- `modules/workspaces/roles.ts` - role ranks and `hasRoleAtLeast`.
- `modules/workspaces/slug.ts` - `slugify` and `slugCandidate`.
- `modules/workspaces/workspace-access.ts` - `createRequireWorkspaceRole`, the single writer of
  `req.membership`; UUID param validation, 404 for non-members, 403 below the minimum role.
- `modules/workspaces/workspaces.{schemas,types,service,controller,routes}.ts` - create/list/read,
  workspace + OWNER membership in one transaction, slug retry on the slug unique constraint.
- `test/db/workspaces.db.test.ts` - 11 integration cases on real PostgreSQL.
- `docs/permissions.md`, ADR 0008, API conventions, architecture updated.

#### Validation

| Step                         | Result              | Evidence                                                                                                     |
| ---------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run typecheck`          | PASS                | backend + frontend `tsc --noEmit`, exit 0                                                                    |
| `npm run lint`               | PASS                | eslint clean, `All files pass linting.`                                                                      |
| `npm test`                   | PASS                | backend 5 files / 27 tests, frontend 10 files / 45 tests                                                     |
| `npm run build`              | PASS                | backend tsc build, `ng build` bundle generated                                                               |
| `npm run format:check`       | PASS (after 1 FAIL) | first run exit 1 on 6 markdown files; fixed with prettier, then `All matched files use Prettier code style!` |
| `npm run test:db -w backend` | PASS                | 3 files / 32 tests, `No pending migrations to apply`                                                         |

#### Review

| Category                 | Result                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| Correctness              | PASS - transaction, slug retry, list scoping, param validation                               |
| Security & authorization | PASS - membership resolved server-side; 404/403 split correct                                |
| API contract             | PASS - envelope, codes, docs match code                                                      |
| Tests                    | CONCERN - 403 branch unexercised; memberCount only asserted at 1                             |
| Design system            | N/A - backend only                                                                           |
| Cross-feature impact     | PASS - additive mount and Request augmentation                                               |
| Maintainability          | PASS - layer split matches auth module                                                       |
| Docs / ADR               | CONCERN - `docs/architecture.md:116` still says "in M4"; `FORBIDDEN` listed before reachable |

#### SKIPs and concerns

- SKIP: none unresolved. The first `test:db` run was skipped because validation stopped at the
  failing format check; it ran and passed after the fix.
- CONCERN (phase 2): the 403 branch has no test today because no phase-1 route requires above
  `MEMBER`. Phase 2's ADMIN-gated add-member path must cover it.
- CONCERN (phase 2): read-access as a plain `MEMBER` is not exercised; add it with the membership
  tests.
- CONCERN (phase 2): `memberCount` is only asserted as 1; assert 2 with two memberships.
- CONCERN (phase 2): `SLUG_TAKEN` after five attempts is documented but unreachable in tests.
- CONCERN (phase 5): stale "in M4" sentence in architecture; `FORBIDDEN` should be described as
  returned from phase 2 onward; ADR 0008 should note the slug-uniqueness inference.

### Phase 2: Membership API and role rules

**Status:** approved (user, 2026-11-11)
**Cycles:** 1/3 (two validation FAILs - `lint` and `format:check` - fixed mechanically; review
required one substantive fix round, re-validated PASS)
**Last updated:** 2026-11-11

#### Implementation

- `modules/workspaces/roles.ts` - `canManageMember`, `canGrantRole`, with the full 3x3 rank matrix
  unit-tested in `roles.test.ts`.
- `modules/workspaces/workspaces.schemas.ts` - `addMemberSchema`, `updateMemberRoleSchema`,
  `memberParamsSchema`.
- `modules/workspaces/workspaces.types.ts` - `WorkspaceMember` DTO and `toWorkspaceMember` mapper;
  never exposes password hashes or sessions.
- `modules/workspaces/workspaces.service.ts` - list, add, change role, remove/leave. The grant rule
  runs before any user lookup; the last-owner count and write share one `$transaction`; `P2002`
  maps to `409 ALREADY_MEMBER` and `P2025` to `404 MEMBER_NOT_FOUND` for the lookup/write race.
- `modules/workspaces/workspaces.controller.ts` - one `requireMembership` helper for all five
  handlers; `workspaceId` always comes from the gate, never the body.
- `modules/workspaces/workspaces.routes.ts` - four routes behind `MEMBER` (GET/PATCH/DELETE) and
  `ADMIN` (POST) gates.
- `test/db/workspaces.db.test.ts` - 48 real-database cases (11 from phase 1, 37 from phase 2).
- `docs/permissions.md`, `docs/api-conventions.md`, ADR 0008 updated.

#### Validation

| Step                         | Result              | Evidence                                                                                           |
| ---------------------------- | ------------------- | -------------------------------------------------------------------------------------------------- |
| `npm run typecheck`          | PASS                | backend + frontend `tsc --noEmit`, no diagnostics                                                  |
| `npm run lint`               | PASS (after 1 FAIL) | first run failed on `expect.any(String)` in the DB test; rewritten with `toMatchObject` + `typeof` |
| `npm test`                   | PASS                | backend 5 files / 32 tests, frontend 10 files / 45 tests, 0 failures                               |
| `npm run build`              | PASS                | backend `tsc -p tsconfig.build.json`; `ng build` emitted `frontend/dist/frontend`                  |
| `npm run format:check`       | PASS (after 1 FAIL) | two files unformatted; `prettier --write`, then `All matched files use Prettier code style!`       |
| `npm run test:db -w backend` | PASS                | 3 files / 69 tests, 0 failures; 48 in `workspaces.db.test.ts`                                      |

#### Review

| Category                 | Result                                                                    |
| ------------------------ | ------------------------------------------------------------------------- |
| Correctness              | PASS - matrix, last owner, idempotent role change, race mapping           |
| Security & authorization | PASS - gate is the only role source; non-member 404 on all four endpoints |
| API contract             | PASS - 201/200/204, envelope, error precedence documented                 |
| Tests                    | CONCERN -> PASS - ordering test re-pinned, MEMBER PATCH deny added        |
| Design system            | N/A - backend only                                                        |
| Cross-feature impact     | PASS - additive routes, existing auth/health untouched                    |
| Maintainability          | PASS - duplicate P2002 guards merged into `isUniqueViolation`             |
| Docs / ADR               | PASS - permissions matrix matches code cell by cell                       |

#### SKIPs and concerns

- SKIP: none. Both failing steps were re-run after the fix; nothing was left unexecuted.
- Phase 1 concerns closed: the 403 gate branch now has a MEMBER-calls-POST case, a plain `MEMBER`
  reads detail and the member list, and `memberCount` is asserted as 2.
- CONCERN (backlog): `SLUG_TAKEN` after five attempts is still documented but unreachable in tests.
- The `409 LAST_OWNER` demotion guard is unreachable while self role changes are always `403`; it is
  kept and commented as defence in depth for a future ownership-transfer flow.
- CONCERN (phase 5): `docs/architecture.md` still says "in M4" and describes membership management as
  future work; ADR 0008 should note the slug-uniqueness inference.

### Phase 3: Workspace list, create form, routing and detail header

**Status:** approved (user, 2026-11-12)
**Cycles:** 1/3 (review returned FAIL once on the detail error state; fixed and re-reviewed PASS)
**Last updated:** 2026-11-12

#### Implementation

- `core/workspaces/workspace.models.ts` - `WorkspaceRole` and `WorkspaceSummary`, matching the API.
- `core/workspaces/workspace.service.ts` - list/create/get; unwraps `{ data }` in the service only,
  URL-encodes the id, contains no authorization logic.
- `core/workspaces/workspace-errors.ts` - context-aware copy (`list`, `create`, `detail`) plus
  `isWorkspaceNotFound`; a 404 never claims the workspace does not exist.
- `features/workspaces/workspace-list-page/` - loading, empty, error + retry, create form with client
  validation, role badge and member count per row, sign-out.
- `features/workspaces/workspace-detail-page/` - header with name, role, count and slug; loading,
  404/400/5xx error states, back link in every error path, retry only where it can help.
- `app.routes.ts` - `/` is the guarded list, `workspaces/:workspaceId` the guarded detail.
- Deleted `features/home/` and its spec; no dangling route or import.
- Out-of-phase and disclosed: `backend/prisma/seed.ts` now also seeds
  `teammate@worknest.local` (a phase-5 item pulled forward so membership can be tested by hand), and
  `README.md`, `docs/architecture.md`, `docs/design-system.md` were corrected where they described
  the signed-in experience as a placeholder.

#### Validation

| Step                         | Result              | Evidence                                                                                    |
| ---------------------------- | ------------------- | ------------------------------------------------------------------------------------------- |
| `npm run typecheck`          | PASS                | backend + frontend `tsc --noEmit`, no diagnostics                                           |
| `npm run lint`               | PASS                | eslint clean, `All files pass linting.`                                                     |
| `npm test`                   | PASS                | backend 5 files / 32 tests, frontend 12 files / 75 tests, 0 failures                        |
| `npm run build`              | PASS                | `workspace-list-page` and `workspace-detail-page` emitted as lazy chunks; initial 256.19 kB |
| `npm run format:check`       | PASS (after 1 FAIL) | `PROGRESS.md` table unformatted; fixed with `prettier --write`, then clean                  |
| `npm run test:db -w backend` | PASS                | 3 files / 69 tests, 0 failures, no pending migrations                                       |

Test arithmetic: 45 baseline - 3 deleted home tests + 16 service + 12 list page + 5 detail = 75.
`npm run db:seed -w backend` was executed and printed both development accounts.

#### Review

| Category                 | Result                                                                    |
| ------------------------ | ------------------------------------------------------------------------- |
| Correctness              | FAIL -> PASS - detail error had no escape hatch and used create-form copy |
| Security & authorization | PASS - display-only role, no client-side permission decision              |
| API contract             | PASS - model matches the backend DTO; envelope unwrapped in the service   |
| Tests                    | PASS - states covered, body/DOM assertions, no `expect.any`               |
| Design system            | CONCERN - error-callout CSS now duplicated three times; phase 4 candidate |
| Cross-feature impact     | PASS - home removed cleanly; routes, guards and `**` redirect intact      |
| Maintainability          | CONCERN - `apiErrorCode` and `memberLabel` duplicated by design, deferred |
| Docs / ADR               | PASS after corrections - README/architecture/design-system match the tree |

#### SKIPs and concerns

- SKIP: no browser or manual smoke run was performed. The build emits both lazy chunks and the page
  specs exercise every state, but nobody has clicked through it; phase 5 owns the manual smoke list.
- Focus falls to `<body>` when "Try again" replaces its container; the list's polite live region is
  only on the loading node, so loaded/empty results are not announced.
- The detail page reads the route id from the snapshot once; a future in-app workspace switcher would
  need a `params` subscription.
- CONCERN (phase 4): the error-callout styles exist three times; decide whether a shared notice
  primitive joins `select-field` or the duplication stays documented.

### Phase 4: Members panel and role-aware controls

**Status:** approved (user, 2026-11-12)
**Cycles:** 1/3 (review PASS, no blockers; four SHOULD FIX findings applied in the same cycle)
**Last updated:** 2026-11-12

#### Implementation

- `shared/ui/select-field/` - native `<select>` with `id`, `label`, `options`, `value`, `hint`,
  `errorMessage`, `disabled` and `valueChange`; hint/error composed into `aria-describedby`;
  `[selected]` per option so the initial value survives Angular's binding order.
- `core/workspaces/workspace.models.ts` - `WorkspaceMember` (five API fields only) and
  `isWorkspaceRole` for narrowing `<select>` output.
- `core/workspaces/workspace.service.ts` - `getMembers`, `addMember`, `changeRole`, `removeMember`;
  envelopes stay private, ids are URL-encoded, no authorization logic in the client.
- `core/workspaces/workspace-errors.ts` - `USER_NOT_FOUND`, `MEMBER_NOT_FOUND`, `ALREADY_MEMBER`,
  `LAST_OWNER` mapped by code; `member` context; `isWorkspaceNotFound` excludes person-404s.
- `features/workspaces/workspace-detail-page/` - members table (name, email, role badge, joined
  date, actions), add-by-email form for ADMIN/OWNER, role select for actions the caller may take,
  two-step remove and leave, optimistic role change with rollback, retry for the members request.
  Role rank is mirrored only to choose what to show; the server re-checks every write.
- `features/workspaces/workspace-list-page/` - role label and badge tone match the detail page
  (disclosed consistency fix, not in the original file list).
- `docs/design-system.md` - `select-field` API, usage, states and accessibility rules.
- `README.md` - removed the stale "until the members panel lands" note beside the second seed
  account (docs accuracy, disclosed).
- Out-of-phase, pre-existing: the second seed account from phase 3 remains the manual test fixture.

#### Validation

| Step                         | Result | Evidence                                                                    |
| ---------------------------- | ------ | --------------------------------------------------------------------------- |
| `npm run typecheck`          | PASS   | backend + frontend `tsc --noEmit`, exit 0                                   |
| `npm run lint`               | PASS   | eslint clean, `All files pass linting.`                                     |
| `npm test`                   | PASS   | backend 5 files / 32 tests; frontend 13 files / 106 tests                   |
| `npm run build`              | PASS   | both lazy chunks emitted; initial 256.89 kB; CSS budget warning fixed       |
| `npm run format:check`       | PASS   | `All matched files use Prettier code style!`                                |
| `npm run test:db -w backend` | PASS   | 3 files / 69 tests, no pending migrations (regression check; API unchanged) |

Test arithmetic: 75 after phase 3 + 7 `select-field` + 6 service/error + 18 detail-page = 106.
The first full run failed one `select-field` test because the expectation ignored the hint id in
`aria-describedby`; the test now asserts the composed value. A later run exposed a real rollback
gap: after a failed role change the native select kept showing the refused role. The detail test now
lets the API answer arrive after the optimistic render, and the row/service tests assert the control
returns to the previous role. No assertion was weakened.

#### Review

| Category                 | Result                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------ |
| Correctness              | PASS after fixes - API order restored after role changes; trimmed email validation   |
| Security & authorization | PASS - UI mirrors the 3x3 matrix for display only; all writes re-checked server-side |
| API contract             | PASS - four calls match routes/status codes; member DTO exposes no internal fields   |
| Tests                    | PASS - success, failure, pending and MEMBER/ADMIN/OWNER visibility cases             |
| Design system            | PASS - tokens only; `select-field` matches `text-field` states and documents them    |
| Cross-feature impact     | PASS - additive service/model/error changes; list badge aligned                      |
| Maintainability          | CONCERN - role label/tone maps and field base CSS duplicated; documented for phase 5 |
| Docs / ADR               | PASS - phase file/checklist record the list-page exception and validation evidence   |

#### SKIPs and concerns

- SKIP: no browser or manual smoke run; phase 5 owns the click-through pass. The build emits both
  lazy chunks and the specs exercise loading, empty, error, pending and success states.
- Focus stays on the same Remove/Leave button across the two-step confirmation because the control
  changes label rather than being replaced. No focus ring is moved programmatically.
- Row order is re-sorted locally after an add or role change to mirror the API (strongest role first,
  then join date); the next load remains authoritative.
- CONCERN (phase 5): `select-field.css` repeats the `text-field` field base; extract shared field
  styles or a base directive only if a third field type appears.
- CONCERN (phase 5): role labels/tones live in both workspace pages; a small shared display map is
  cheaper than a third copy.
- CONCERN (backlog): `SLUG_TAKEN` after five attempts is still documented but unreachable in tests.
- CONCERN (phase 5): stale "members panel is the next slice" sentence in `docs/architecture.md`.

### Phase 5: Seed account, README and learning record

**Status:** approved (user, 2026-11-30)
**Cycles:** 0/3
**Last updated:** 2026-11-30

#### Implementation

- `backend/prisma/seed.ts` — second development account `teammate@worknest.local`, same
  production guard and idempotent upsert. Pulled forward from phase 3 so membership can be tried by
  hand; phase 5 verified it.
- `README.md` — status, sign-in flow, project structure, roadmap and QA-guide links.
- `docs/architecture.md` — final M5 wording; stale "in M4" and "members panel is next" sentences
  removed.
- `docs/design-system.md` — `select-field` API, states and accessibility rules.
- `docs/api-conventions.md` — final workspace and membership endpoint/error-code audit.
- `docs/permissions.md` — every row marked implemented.
- `docs/decisions/0008-workspace-tenancy-and-roles.md` — tenancy, the 404/403 split, role ranks and
  the last-owner concurrency caveat.
- `docs/learning/07-workspaces-and-authorization.md` and `07-exercises.md` — concepts and exercises;
  `docs/learning/README.md` indexes them.
- `docs/qa/` — new convention (`README.md`, `_template.md`) plus `M5-workspaces.md`: 20 manual cases,
  API refusal checks, accessibility checks, cleanup and an evidence log.
- `AGENTS.md` — §8 now requires a QA guide after each significant chunk of implementation.

#### Validation

| Step                         | Result              | Evidence                                                                                                                                        |
| ---------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`          | PASS                | backend + frontend `tsc --noEmit`, exit 0 (validator, 2026-11-26)                                                                               |
| `npm run lint`               | PASS                | backend eslint clean; frontend `All files pass linting.`; exit 0                                                                                |
| `npm test`                   | PASS                | backend 5 files / 32 tests; frontend 13 files / 106 tests; exit 0                                                                               |
| `npm run build`              | PASS                | backend `tsc -p tsconfig.build.json`; `ng build`, initial 256.89 kB; exit 0                                                                     |
| `npm run format:check`       | PASS (after 1 FAIL) | first run flagged `PROGRESS.md`; `prettier --write`, then `All matched files use Prettier code style!`                                          |
| `npm run test:db -w backend` | PASS (after 1 FAIL) | first validator run crashed at the native worker (`0xC0000409`) after 58/69; two clean re-runs, 3 files / 69 tests, exit 0; not reproducible    |
| `npm run db:seed -w backend` | PASS                | printed `demo@worknest.local` and `teammate@worknest.local`; exit 0                                                                             |
| Manual browser smoke         | SKIP                | delegated to `docs/qa/M5-workspaces.md` by user decision; API checks executed and matched `200/404/403/409/401/400`; 20 UI cases remain NOT RUN |

#### Review

| Category                 | Result                                                                                                                  |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Correctness              | PASS - QA API script executed end-to-end; all six codes matched; expected UI labels checked against the templates       |
| Security & authorization | PASS - 404/403 split, last-owner rule, HttpOnly cookie and display-only client checks match the code                    |
| API contract             | PASS - endpoints, status codes and error codes match the routes and `docs/api-conventions.md`                           |
| Tests                    | PASS - 32 backend, 106 frontend, 69 database; the transient worker crash is recorded and did not reproduce              |
| Design system            | PASS - `select-field` API, states and accessibility rules match the component                                           |
| Cross-feature impact     | PASS - home feature removed cleanly; routes, guards and fallback redirect intact                                        |
| Maintainability          | CONCERN - error-callout CSS, role label/tone maps and field base CSS remain duplicated; documented as backlog           |
| Docs / ADR               | PASS after fixes - ADR concurrency wording corrected; QA script quoting fixed and executed; learning scope date updated |

#### SKIPs and concerns

- SKIP (accepted): manual browser smoke was not performed in this cycle. The user will run
  `docs/qa/M5-workspaces.md` after sign-off; its 20 UI cases are `NOT RUN`. The API half of the guide
  was executed and passed. Approving phase 5 accepts this SKIP.
- SKIP (backlog): the `SLUG_TAKEN` ceiling after five attempts is documented but not reachable in a
  test without seeding colliding slugs.
- CONCERN: one `test:db` run crashed at the vitest worker level (`0xC0000409`, 58/69 tests). Two
  immediate re-runs passed 69/69 and nothing changed in the tree. Treat a native crash as a possible
  flake, re-run once, and investigate `argon2`/fork limits only if it recurs.
- CONCERN (backlog): the error-callout styles exist three times; role label/tone maps live in both
  workspace pages; `select-field` repeats the `text-field` field base.
- CONCERN (backlog): the detail page reads the route id from the snapshot once; a future in-app
  workspace switcher needs a `params` subscription.
- CONCERN (backlog): after "Try again" replaces its container, focus falls to `<body>`; the polite
  live region is only on the loading node, so loaded and empty results are not announced.

## Validation history

| Date       | Phase | Step                      | Result | Notes                                             |
| ---------- | ----- | ------------------------- | ------ | ------------------------------------------------- |
| 2026-11-10 | 1     | typecheck/lint/test/build | PASS   | baseline and phase runs                           |
| 2026-11-10 | 1     | format:check              | FAIL   | 6 markdown files unformatted; fixed mechanically  |
| 2026-11-10 | 1     | format:check              | PASS   | after `prettier --write`                          |
| 2026-11-10 | 1     | test:db                   | PASS   | 32 tests, no pending migrations                   |
| 2026-11-11 | 2     | lint                      | FAIL   | `expect.any(String)` tripped no-unsafe-assignment |
| 2026-11-11 | 2     | format:check              | FAIL   | 2 files unformatted; fixed with prettier          |
| 2026-11-11 | 2     | full suite                | PASS   | 48 DB cases; 69/69 across 3 files                 |
| 2026-11-11 | 2     | full suite (review fixes) | PASS   | race guards + 6 cases; 69/69                      |
| 2026-11-11 | 2     | full suite (final tidy)   | PASS   | ordering test re-pinned; 69/69                    |
| 2026-11-12 | 3     | format:check              | FAIL   | `PROGRESS.md` table unformatted; fixed            |
| 2026-11-12 | 3     | full suite                | PASS   | 75 frontend tests; 69/69 DB                       |
| 2026-11-12 | 3     | full suite (review fixes) | PASS   | detail error + 2 tests; 75 frontend; 69/69 DB     |
| 2026-11-12 | 3     | full suite (final polish) | PASS   | 404 retry assertion added; 75 frontend; 69/69 DB  |
| 2026-11-12 | 4     | frontend test             | FAIL   | `aria-describedby` expectation missed the hint id |
| 2026-11-12 | 4     | frontend test             | FAIL   | failed role change left the native select stale   |
| 2026-11-12 | 4     | full suite (review fixes) | PASS   | 106 frontend; 32 backend; 69/69 DB; build clean   |
| 2026-11-26 | 5     | format:check              | FAIL   | `PROGRESS.md` table unformatted; fixed            |
| 2026-11-26 | 5     | full suite                | PASS   | 32 backend; 106 frontend; build clean             |
| 2026-11-26 | 5     | test:db                   | FAIL   | transient worker crash `0xC0000409`; 58/69        |
| 2026-11-26 | 5     | test:db                   | PASS   | two clean re-runs, 69/69; not reproducible        |
| 2026-11-30 | 5     | QA API checks             | PASS   | `200/404/403/409/401/400`; test data cleaned up   |
