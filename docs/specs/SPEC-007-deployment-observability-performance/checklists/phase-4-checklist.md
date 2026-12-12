# Phase 4 checklist

## Files

- [ ] Only the files declared in the phase were created or modified.
- [ ] The M10 review links to the M11 evidence.

## Behavior

- [ ] The runtime image audit checks the built image, not the manifest.
- [ ] Trusted-proxy behavior is proven with a real forwarded header.
- [ ] Request-id spoofing is bounded and tested.
- [ ] Every deferred control names a trigger.

## Validation

- [ ] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [ ] Runtime dependency audit output recorded.
- [ ] `npm audit --omit=dev` output recorded.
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
