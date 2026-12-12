# Phase 3 checklist

## Files

- [ ] Only the workflow, README, testing doc and progress files changed.
- [ ] No test assertion was changed to make CI green.

## Behavior

- [ ] The workflow triggers on push and pull request.
- [ ] PostgreSQL is a service with a health check.
- [ ] Format, typecheck, lint, unit, DB, build and E2E steps are present.
- [ ] Chromium is installed explicitly.
- [ ] Failure artifacts are uploaded and retention is bounded.
- [ ] No secret beyond the automatic token is required.

## Validation

- [ ] The workflow is valid YAML.
- [ ] The documented commands pass locally — evidence attached.
- [ ] The first GitHub Actions run is observed, or `NOT RUN` with the blocker.
- [ ] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [ ] No new dependency without approval.
- [ ] No secrets, tokens, or passwords committed or logged.
- [ ] Authorization enforced server-side (if the phase touches an API).
- [ ] Tests cover success and failure paths; no test was weakened.
- [ ] Migrations are additive and no applied migration was edited.
- [ ] Architecture, API conventions, design system, or ADR updated if behavior changed.

## Sign-off

- Implementer: orchestrator
- Validator:
- Reviewer:
- User:
