# Phase 2 checklist

## Files

- [x] Only the files declared in the phase were created or modified.
- [x] No logging dependency was added.

## Behavior

- [x] Every response, including 404 and 500, carries `X-Request-Id`.
- [x] Incoming ids are ignored unless `TRUST_PROXY` is set and the value is safe.
- [x] One request produces one finish log line with status and duration.
- [x] Authenticated requests log `userId`; anonymous requests do not log an email.
- [x] Query strings, bodies, cookies and authorization headers never appear in logs.
- [x] Redaction is recursive and non-mutating.
- [x] The 500 log's id matches the response header.

## Validation

- [x] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [x] Targeted request-id and redaction tests pass.
- [x] Manual header checks recorded with real output.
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
