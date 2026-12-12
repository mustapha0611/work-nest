# Phase 3 checklist

## Files

- [ ] Only the files declared in the phase were created or modified.
- [ ] No measurement dependency was added.

## Behavior

- [ ] The seed is deterministic and idempotent.
- [ ] The seed refuses production.
- [ ] The load script authenticates once and measures four endpoints.
- [ ] Failures make the script exit non-zero.
- [ ] Results and plans are recorded with dataset size and environment.
- [ ] The index decision follows the plan, not a hunch.

## Validation

- [ ] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [ ] `perf:seed` and `perf:load` output is pasted into the progress file.
- [ ] `EXPLAIN` plans are pasted with the query they belong to.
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
