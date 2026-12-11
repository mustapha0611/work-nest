# Phase 2 checklist

## Files

- [x] Only `openapi/paths/*`, `openapi/schemas.ts`, the registry and the OpenAPI tests changed.

## Behavior

- [x] Every route in the four route files appears exactly once.
- [x] Query, path and body schemas match the runtime Zod schemas.
- [x] Responses match the controllers' envelopes and status codes.
- [x] Role requirements are described and still enforced by the server.
- [x] No secret, cookie value or real personal data appears in an example.
- [x] The operation-list test fails if an entry is missing or duplicated.

## Validation

- [x] All five validation commands pass — evidence attached.
- [x] The manual route-file comparison is recorded.
- [x] One documented request per module was exercised.

## Iron rules

- [x] No controller or service behavior changed.
- [x] No unapproved dependency.
- [x] No test was weakened.

## Sign-off

- Implementer: orchestrator (2026-12-11)
- Validator: orchestrator — typecheck, lint, test and build passed (2026-12-11)
- Reviewer: orchestrator
- User: pending approval
