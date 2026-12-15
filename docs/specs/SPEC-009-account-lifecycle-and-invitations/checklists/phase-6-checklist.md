# Phase 6 checklist

## Files

- [ ] Only the files declared in the phase were created or modified.
- [ ] No application, schema, migration or test change was made as part of documentation.
- [ ] No existing ADR was rewritten; the new ADR links to the old ones instead.
- [ ] No `.env`, generated client, report artifact or credential is committed.

## Behavior

- [ ] ADR 0013 records context, decisions, rejected alternatives and consequences, including the
      production `503` and the missing provider.
- [ ] Architecture, API conventions, permissions and testing documents match the implemented
      behavior.
- [ ] README setup explains `EMAIL_TRANSPORT`, the outbox URL, and the development-only warning.
- [ ] Roadmap includes M13 and is consistent with the rest of the table.
- [ ] Learning note 15 and exercises are linked from the learning README.
- [ ] The M13 QA guide follows the template and is linked from `docs/qa/README.md`.
- [ ] Every QA case has a real result; unrun cases stay `NOT RUN` and every SKIP names what was not
      run and why.
- [ ] Documentation links added or changed resolve to existing files.

## Validation

- [ ] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [ ] `npm run test:db -w backend` passes and the count is recorded.
- [ ] `npm run e2e` passes and the count/duration is recorded.
- [ ] The production-like checks confirm `503 EMAIL_UNAVAILABLE` and outbox `404`.
- [ ] The QA guide's executed cases match the evidence log.
- [ ] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [ ] No new dependency without approval.
- [ ] No secret, token, link or password is committed or logged.
- [ ] Architecture, API conventions, design system or ADR updated because behavior changed.
- [ ] No test was weakened to make the final gate pass.
- [ ] No applied migration was edited.
- [ ] Status is `awaiting_approval`, not `approved`, until the user signs off.

## Sign-off

- Implementer:
- Validator:
- Reviewer:
- User:
