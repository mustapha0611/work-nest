# Phase 5 checklist

## Files

- [ ] Only the files declared in the phase were created or modified.
- [ ] Every new document is linked from an index or the README.

## Behavior

- [ ] ADRs match the implemented topology and logging.
- [ ] Deployment, observability and performance docs are runnable and accurate.
- [ ] Learning note 13 has exercises and understanding questions.
- [ ] QA cases that were not run are `NOT RUN`, with reasons.
- [ ] Architecture and README no longer describe deployment as future work.

## Validation

- [ ] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [ ] `test:db`, compose config and image builds recorded.
- [ ] Link check recorded (manual or command).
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
