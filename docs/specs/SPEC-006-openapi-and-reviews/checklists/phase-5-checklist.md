# Phase 5 checklist

## Files

- [x] Only the declared docs and status files changed.

## Content

- [x] ADR records context, decision, alternatives and consequences.
- [x] Learning note and exercises are linked from the index.
- [x] QA guide follows the template and links the spec.
- [x] README and the three indexes link the new documents.
- [x] The spec status files match reality.

## Verification

- [x] `npm run format:check` passes — evidence attached.
- [x] `npm run test:db -w backend` passes — evidence attached.
- [x] QA API checks ran and their output is recorded.
- [x] Every unrun case is `NOT RUN`; every SKIP names its reason.

## Iron rules

- [x] No documentation claims an unverified behavior.
- [x] No secret or real personal data in examples.

## Sign-off

- Implementer: orchestrator (2026-12-11)
- Validator: orchestrator — format:check, test:db, test, typecheck, lint and build passed (2026-12-11)
- Reviewer: orchestrator
- User: pending approval
