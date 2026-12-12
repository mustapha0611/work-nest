# Phase 4 checklist

## Files

- [ ] Only the declared docs, index and status files were created or modified.
- [ ] Every new document is linked from an index or the README.

## Behavior

- [ ] ADR 0012 matches the suite and workflow that exist.
- [ ] `docs/testing.md` has runnable commands for every layer.
- [ ] Learning note 14 and exercises explain the integration seams.
- [ ] The QA guide keeps unrun cases `NOT RUN` with reasons.
- [ ] README, architecture and roadmap no longer describe testing or CI as future work.

## Validation

- [ ] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [ ] `npm run e2e` and `npm run test:db` output is recorded.
- [ ] The GitHub Actions result is recorded or `NOT RUN` with the blocker.
- [ ] Relative links were checked.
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
