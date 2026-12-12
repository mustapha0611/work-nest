# Phase 5 checklist

## Files

- [x] Only the files declared in the phase were created or modified.
- [x] Every new document is linked from an index or the README.

## Behavior

- [x] ADRs match the implemented topology and logging.
- [x] Deployment, observability and performance docs are runnable and accurate.
- [x] Learning note 13 has exercises and understanding questions.
- [x] QA cases that were not run are `NOT RUN`, with reasons.
- [x] Architecture and README no longer describe deployment as future work.

## Validation

- [x] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [x] `test:db`, compose config and image builds recorded.
- [x] Link check recorded (manual or command).
- [x] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [x] No new dependency without approval.
- [x] No secrets, tokens, or passwords committed or logged.
- [x] Authorization enforced server-side (if the phase touches an API).
- [x] Tests cover success and failure paths; no test was weakened.
- [x] Migrations are additive and no applied migration was edited.
- [x] Architecture, API conventions, design system, or ADR updated if behavior changed.

## Sign-off

- Implementer: orchestrator
- Validator:
- Reviewer:
- User:
