# Phase 5: Docs, ADR, learning note and QA guide

**Status:** awaiting_approval
**Depends on:** Phases 1–4

## Goal

The project record explains how the OpenAPI document is produced and consumed, why it is generated,
what the reviews found, and how a person verifies M10 by hand.

## Files

### Create

- `docs/decisions/0009-openapi-generated-from-zod.md`
- `docs/learning/12-openapi-and-reviews.md`
- `docs/learning/12-exercises.md`
- `docs/qa/M10-openapi-and-reviews.md`

### Modify

- `docs/api-conventions.md` — link the live document and describe the generation rule.
- `docs/architecture.md` — the `openapi/` module and its place in the request lifecycle.
- `docs/design-system.md` — any accessibility fix or pattern added in phase 4.
- `docs/decisions/README.md`, `docs/learning/README.md`, `docs/qa/README.md`, `README.md`.
- `docs/specs/SPEC-006-openapi-and-reviews/**` status files.

## Requirements

- ADR states context, decision, alternatives (hand-written YAML, 3.0 vs 3.1, UI hosting), and
  consequences (response schemas to maintain, runtime docs dependency, no drift test).
- Learning note explains schema-first contracts, OpenAPI components, security schemes, why
  `/api/docs` is gated, and how the security/a11y reviews were scoped.
- QA guide follows `docs/qa/_template.md`: setup, happy paths, negative cases, authorization cases,
  accessibility cases, API checks with the real output, cleanup, SKIPs and an evidence log.
- README and the three indexes link the new documents.
- No document claims a check ran unless it did. Browser cases stay `NOT RUN`.

## Acceptance criteria

- [x] ADR and learning note are linked and accurate.
- [x] QA guide has runnable commands and real recorded output.
- [x] Every SKIP names what was not run and why.
- [x] The spec status files reflect the final state.
- [x] `npm run format:check` passes.

## Validation

```text
npm run format:check
npm run test:db -w backend
Manual: follow the QA guide's API checks
```

## Notes for the implementer

- Keep the teaching tone of notes 01–11: concept first, then the code, then what it costs.
- Do not paste real cookies, tokens or account passwords into the guide; use the documented seed
  accounts and `curl` cookie jars.
