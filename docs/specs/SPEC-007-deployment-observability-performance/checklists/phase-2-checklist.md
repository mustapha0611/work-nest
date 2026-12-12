# Phase 2 checklist

## Files

- [ ] Only the files declared in the phase were created or modified.
- [ ] No logging dependency was added.

## Behavior

- [ ] Every response, including 404 and 500, carries `X-Request-Id`.
- [ ] Incoming ids are ignored unless `TRUST_PROXY` is set and the value is safe.
- [ ] One request produces one finish log line with status and duration.
- [ ] Authenticated requests log `userId`; anonymous requests do not log an email.
- [ ] Query strings, bodies, cookies and authorization headers never appear in logs.
- [ ] Redaction is recursive and non-mutating.
- [ ] The 500 log's id matches the response header.

## Validation

- [ ] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [ ] Targeted request-id and redaction tests pass.
- [ ] Manual header checks recorded with real output.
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
