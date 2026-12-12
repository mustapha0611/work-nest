# Phase 4 checklist

## Files

- [x] Only the files declared in the phase were created or modified.
- [x] The M10 review links to the M11 evidence.

## Behavior

- [x] The runtime image audit checks the built image, not the manifest.
- [x] Trusted-proxy behavior is proven with a real forwarded header.
- [x] Request-id spoofing is bounded and tested.
- [x] Every deferred control names a trigger.

## Validation

- [x] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [x] Runtime dependency audit output recorded.
- [x] `npm audit --omit=dev` output recorded.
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
