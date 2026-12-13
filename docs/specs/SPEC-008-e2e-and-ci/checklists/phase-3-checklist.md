# Phase 3 checklist

## Files

- [ ] Only the workflow, README, testing doc and progress files changed.
  - Deviation: `backend/src/app.test.ts` changed and `backend/src/middleware/rate-limit.test.ts` was
    added after CI exposed a hidden PostgreSQL dependency in the limiter test. The user approved the
    relocation. It is recorded in the phase file; coverage was preserved.
- [ ] No test assertion was changed to make CI green.
  - Deviation: the spoofed-header assertions moved to a focused limiter test with the same expected
    statuses. Nothing was relaxed to turn the job green; the assertion that failed was made
    database-free, not weaker.

## Behavior

- [x] The workflow triggers on push and pull request.
- [x] PostgreSQL is a service with a health check.
- [x] Format, typecheck, lint, unit, DB, build and E2E steps are present.
- [x] Chromium is installed explicitly.
- [x] Failure artifacts are uploaded and retention is bounded (seven days, `if: failure()`).
- [x] No secret beyond the automatic token is required.

## Validation

- [x] The workflow is valid YAML — parsed with `yaml`, three jobs and the expected triggers.
- [x] The documented commands pass locally — evidence attached in the phase file.
- [x] The first GitHub Actions run is observed, or `NOT RUN` with the blocker — three runs recorded;
      the third (`49109754437`) is green.
- [x] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [x] No new dependency without approval — CI uses actions only; `@playwright/test` was already
      approved.
- [x] No secrets, tokens, or passwords committed or logged — the workflow has no secret; service
      passwords are throwaway and job-scoped.
- [x] Authorization enforced server-side (if the phase touches an API) — no API change.
- [x] Tests cover success and failure paths; no test was weakened — see the recorded deviation.
- [x] Migrations are additive and no applied migration was edited — none changed.
- [x] Architecture, API conventions, design system, or ADR updated if behavior changed — ADR 0012 is
      Phase 4; the phase file records the CI decisions.

## Sign-off

- Implementer: orchestrator
- Validator: orchestrator (local gate + three GitHub runs)
- Reviewer: pending
- User:
