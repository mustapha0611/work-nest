# Progress: SPEC-009

**Status legend:** `pending` · `in_progress` · `impl_done` · `validated` · `reviewed` ·
`awaiting_approval` · `approved` · `blocked`

**Cycle:** one implement → validate → review pass that ends in FAIL. Reset to `0/3` on approval and
on user-directed re-implementation. Three failed cycles → `blocked`.

## Summary

| Phase | Status   | Cycles | Last agent   | Notes                                                                            |
| ----- | -------- | ------ | ------------ | -------------------------------------------------------------------------------- |
| 1     | approved | 0/3    | orchestrator | Schema, migration, token helper, email transport and outbox; approved 2026-12-15 |
| 2     | pending  | 0/3    | —            | Registration, verification, resend, login gate and dev outbox API                |
| 3     | pending  | 0/3    | —            | Register and verify screens, login verification state                            |
| 4     | pending  | 0/3    | —            | Invitation API, accept/decline, inviter authority re-check                       |
| 5     | pending  | 0/3    | —            | Invitation UI, onboarding return path and browser journeys                       |
| 6     | pending  | 0/3    | —            | ADR, docs, learning note, QA guide and final validation                          |

Overall: **in_progress** (2026-12-15). Phase 1 is approved. The user approved SPEC-009 and all seven
decisions on 2026-12-14. Phase 2 starts next.

## Phase details

### Phase 1: Data model and email transport

**Status:** approved
**Cycles:** 0/3
**Last updated:** 2026-12-15

#### Implementation

- Schema: `User.emailVerifiedAt`, `EmailVerificationToken`, `WorkspaceInvitation` with the declared
  unique keys, indexes and relation delete behavior. Validated with `prisma format` and
  `prisma validate`.
- Migration `20261214200428_account_lifecycle` generated with `--create-only`, reviewed, given the
  `User.emailVerifiedAt` backfill before application, then applied with `prisma migrate dev`;
  client regenerated with `prisma generate`.
- Added `backend/src/lib/opaque-token.ts` and tests; `session-token.ts` delegates to it with the
  same exported names.
- Added `backend/src/lib/email/{transport,outbox,index}.ts` and tests: availability flag, bounded
  in-memory outbox, normalized recipient filter, copies, per-instance isolation, unavailable
  transport retains nothing and never echoes message content.
- Env: `EMAIL_TRANSPORT` (safe default: `outbox` outside production, `none` in production; explicit
  `outbox` in production rejected), `EMAIL_VERIFICATION_TTL_HOURS` (1–72, default 24),
  `INVITATION_TTL_DAYS` (1–30, default 7); tests added.
- Seed marks both demo accounts verified and active on create and update; `.env.example` documents
  the new variables.
- Review fixes: `createEmailService` now refuses an outbox env assembled by hand in production, the
  outbox capacity is pinned literally in its test, and the seed repairs `deactivatedAt`.
- No route, controller, OpenAPI, frontend or second-migration changes. No new dependency.

#### Validation

The validator subagent could not run because the provider's free usage limit was reached. The
orchestrator ran every required command directly; the evidence below is the actual final run.

| Step                              | Result | Evidence                                                                                     |
| --------------------------------- | ------ | -------------------------------------------------------------------------------------------- |
| `npm run typecheck`               | PASS   | exit 0; backend, frontend and `e2e/tsconfig.json` clean                                      |
| `npm run lint`                    | PASS   | exit 0; backend ESLint clean after removing two `require-await` test errors, frontend clean  |
| `npm test`                        | PASS   | exit 0; backend 12 files / 114 tests, frontend 20 files / 170 tests                          |
| `npm run build`                   | PASS   | exit 0; backend `tsc` and Angular production bundle (260.36 kB initial)                      |
| `npm run format:check`            | PASS   | exit 0; "All matched files use Prettier code style!"                                         |
| `npm run db:generate -w backend`  | PASS   | exit 0; Prisma Client 7.10.1 generated                                                       |
| `npm run test:db -w backend`      | PASS   | exit 0; 3 migrations found, no pending; 6 files / 143 tests                                  |
| `npm run e2e:db`                  | PASS   | exit 0; migration applied, data truncated, both demo accounts seeded                         |
| Seeded verification query         | PASS   | `worknest_e2e_test`: `demo@worknest.local` and `teammate@worknest.local` both `verified = t` |
| Migration inspection              | PASS   | additive tables/columns/indexes/FKs; backfill at line 63; no applied migration edited        |
| Scope inspection                  | PASS   | no package, OpenAPI, frontend or e2e changes; generated client untracked                     |
| `prisma migrate status` (test DB) | PASS   | "Database schema is up to date!" with 3 migrations                                           |

SKIP: the full `npm run e2e` browser suite was not run in Phase 1. No browser-visible behavior
changed, and the registration/invitation journeys belong to Phase 5. `npm run e2e:db` did run.

#### Review

Independent reviewer verdict: **PASS WITH CONCERNS**. The four required changes were applied before
this record: seed deactivation repair, a local production-outbox guard in `createEmailService`, a
literal outbox-capacity assertion, and corrected status lines.

| Category      | Result  | Evidence                                                                                       |
| ------------- | ------- | ---------------------------------------------------------------------------------------------- |
| Correctness   | PASS    | relations, uniqueness, indexes, delete behavior and backfill match the phase                   |
| Security      | PASS    | raw tokens never stored/logged; production cannot select the outbox; unavailable keeps nothing |
| Tests         | PASS    | new token/outbox/env tests cover success and boundaries; no existing test weakened             |
| Documentation | CONCERN | status lines were stale; fixed. Phase 6 owns the ADR, architecture and QA docs                 |

#### Notes

- Approved by the user on 2026-12-15.
- Deferred concerns for later phases: a DB-level email-normalization invariant, indexes on
  `invitedById`/`acceptedById`, DB tests for the new unique key/cascades, a shared production-env
  test helper, empty-string handling for `EMAIL_TRANSPORT`, batched backfill for a large user table,
  and a database-name guard in the seed. None blocks Phase 1.
- Migration applied to `worknest`, `worknest_test` and `worknest_e2e_test`. The backfill marked the
  two existing accounts verified.
- No new dependency; no secrets, tokens or links were committed or logged.

### Phase 2: Registration and verification API

**Status:** pending
**Cycles:** 0/3
**Last updated:** 2026-12-14

#### Implementation

-

#### Validation

| Step | Result | Evidence |
| ---- | ------ | -------- |
|      |        |          |

#### Review

| Category      | Result | Evidence |
| ------------- | ------ | -------- |
| Correctness   |        |          |
| Security      |        |          |
| Tests         |        |          |
| Documentation |        |          |

#### Notes

-

### Phase 3: Registration and verification UI

**Status:** pending
**Cycles:** 0/3
**Last updated:** 2026-12-14

#### Implementation

-

#### Validation

| Step | Result | Evidence |
| ---- | ------ | -------- |
|      |        |          |

#### Review

| Category      | Result | Evidence |
| ------------- | ------ | -------- |
| Correctness   |        |          |
| Accessibility |        |          |
| Tests         |        |          |
| Design system |        |          |

#### Notes

-

### Phase 4: Invitation API

**Status:** pending
**Cycles:** 0/3
**Last updated:** 2026-12-14

#### Implementation

-

#### Validation

| Step | Result | Evidence |
| ---- | ------ | -------- |
|      |        |          |

#### Review

| Category     | Result | Evidence |
| ------------ | ------ | -------- |
| Correctness  |        |          |
| Security     |        |          |
| Tests        |        |          |
| API contract |        |          |

#### Notes

-

### Phase 5: Invitation UI and browser journeys

**Status:** pending
**Cycles:** 0/3
**Last updated:** 2026-12-14

#### Implementation

-

#### Validation

| Step | Result | Evidence |
| ---- | ------ | -------- |
|      |        |          |

#### Review

| Category      | Result | Evidence |
| ------------- | ------ | -------- |
| Correctness   |        |          |
| Accessibility |        |          |
| Tests         |        |          |
| Design system |        |          |

#### Notes

-

### Phase 6: Documentation and final validation

**Status:** pending
**Cycles:** 0/3
**Last updated:** 2026-12-14

#### Implementation

-

#### Validation

| Step | Result | Evidence |
| ---- | ------ | -------- |
|      |        |          |

#### Review

| Category      | Result | Evidence |
| ------------- | ------ | -------- |
| Documentation |        |          |
| QA guide      |        |          |
| Final gate    |        |          |

#### Notes

-
