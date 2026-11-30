# Phase 1 checklist

## Files

- [x] Only the files declared in the phase were created or modified.
- [x] No schema, migration, frontend, dependency or `.opencode/` file changed.

## Behavior

- [x] The phase goal is met: create, list and read workspaces behind the tenancy gate.
- [x] Invalid input and boundary cases are handled (bad UUID, bad name, anonymous, non-member).
- [x] Error paths documented and exercised (API only; no UI states in this phase).

## Validation

- [x] Every command in the orchestration skill's "Validation commands" list passes - evidence
      attached in PROGRESS.md.
- [x] `npm run test:db -w backend` passes - evidence attached.
- [x] Every SKIP has a reason and was surfaced (the first `test:db` SKIP was caused by the failing
      format check and resolved on re-run).

## Iron rules

- [x] No new dependency without approval.
- [x] No secrets, tokens, or passwords committed or logged.
- [x] Authorization enforced server-side; non-member gets 404, member without role gets 403.
- [x] Tests cover success and failure paths; no test was weakened.
- [x] Migrations are additive and no applied migration was edited (none appeared).
- [x] Architecture, API conventions, permissions or ADR updated to match behavior.

Open concerns carried forward are listed in PROGRESS.md (403 branch coverage, memberCount, SLUG_TAKEN,
doc wording).

## Sign-off

- Implementer: implementer subagent (2 dispatches; docs completed in the second)
- Validator: validator subagent (PASS after formatting fix)
- Reviewer: reviewer subagent (PASS, no blocking changes)
- User: approved 2026-11-11
