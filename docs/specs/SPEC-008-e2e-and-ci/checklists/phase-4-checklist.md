# Phase 4 checklist

## Files

- [x] Only the declared docs, index and status files were created or modified.
- [x] Every new document is linked from an index or the README.

## Behavior

- [x] ADR 0012 matches the suite and workflow that exist.
- [x] `docs/testing.md` has runnable commands for every layer.
- [x] Learning note 14 and exercises explain the integration seams.
- [x] The QA guide keeps unrun cases `NOT RUN` with reasons.
- [x] README, architecture and roadmap no longer describe testing or CI as future work.

## Validation

- [x] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached: format, typecheck, lint, unit, DB, build, E2E (twice).
- [x] `npm run e2e` and `npm run test:db` output is recorded — 18 tests twice; 143 DB tests.
- [x] The GitHub Actions result is recorded or `NOT RUN` with the blocker — run `49109754437` passed
      all three jobs.
- [x] Relative links were checked — 126 links, 0 dead.
- [x] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [x] No new dependency without approval — none added in Phase 4.
- [x] No secrets, tokens, or passwords committed or logged — only the documented demo accounts.
- [x] Authorization enforced server-side (if the phase touches an API) — no API change.
- [x] Tests cover success and failure paths; no test was weakened — no test changed in Phase 4.
- [x] Migrations are additive and no applied migration was edited — none changed.
- [x] Architecture, API conventions, design system, or ADR updated if behavior changed — ADR 0012,
      architecture and testing docs updated.

## Sign-off

- Implementer: orchestrator
- Validator: orchestrator (final gate + link check + CI run 49109754437)
- Reviewer: pending
- User:
