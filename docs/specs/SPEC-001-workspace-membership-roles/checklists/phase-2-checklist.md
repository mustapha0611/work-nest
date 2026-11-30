# Phase 2 checklist

## Files

- [x] Only the workspace module files, their tests, and the three docs (`permissions.md`,
      `api-conventions.md`, ADR 0008) changed.
- [x] No schema, migration, frontend or dependency file changed.

## Behavior

- [x] The phase goal is met: list, add, change role, remove, leave.
- [x] Each rule has allow and deny coverage: the 3x3 rank matrix is unit-tested in `roles.test.ts`;
      the DB suite covers representative cells of every endpoint and every error path.
- [x] Last-owner invariant holds for remove and leave (demotion guard is defence in depth and is
      unreachable until ownership transfer).
- [x] Non-member gets 404; insufficient role gets 403; duplicate gets 409; unknown account 404.

## Validation

- [x] Every command in the orchestration skill's list passes - evidence attached (see PROGRESS.md).
- [x] `npm run test:db -w backend` passes - evidence attached (69/69 across 3 files).
- [x] Every SKIP has a reason and was surfaced (there were none at sign-off).

## Iron rules

- [x] No new dependency.
- [x] No secrets logged; responses exclude password hashes and session data.
- [x] Authorization enforced server-side, not only hidden in UI (there is no UI yet).
- [x] Tests cover success and failure; none weakened.
- [x] Permissions doc and API conventions match the code.

## Sign-off

- Implementer: implementer agent, 2026-11-11
- Validator: validator agent, 2026-11-11 (final run: 69/69 DB tests)
- Reviewer: reviewer agent, 2026-11-11 (PASS after required-fix re-review)
- User: approved 2026-11-11
