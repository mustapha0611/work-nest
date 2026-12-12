# Phase 2 checklist

## Files

- [ ] Only the declared journey, support and config files were created or modified.
- [ ] Application source, schema and migrations are untouched.

## Behavior

- [ ] Authentication, workspace, project, task, authorization and keyboard journeys exist.
- [ ] Each test creates uniquely named data.
- [ ] One sign-in per role is reused through storage state.
- [ ] A member refusal is proven in the UI and at the API boundary.
- [ ] Cross-workspace access returns `404` or `403`, never data.
- [ ] Sign-out revokes the session.
- [ ] No retries hide a flaky result.

## Validation

- [ ] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [ ] `npm run e2e` output is recorded for every spec file.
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
