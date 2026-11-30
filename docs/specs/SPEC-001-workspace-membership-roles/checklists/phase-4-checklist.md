# Phase 4 checklist

## Files

- [x] Only the listed frontend files and `docs/design-system.md` changed. The list page gained the
      shared role label/tone and `README.md` lost a stale seed note (both disclosed in the phase
      file); no backend, package or lockfile changed.
- [x] No backend or dependency change.

## Behavior

- [x] The phase goal is met: members list, add, role change, remove, leave.
- [x] Loading, empty, error and success states are handled for every request.
- [x] `403`, `404 USER_NOT_FOUND`, `409 ALREADY_MEMBER`, `409 LAST_OWNER` are readable and recoverable.

## Validation

- [x] Every command in the orchestration skill's list passes - evidence in `PROGRESS.md`.
- [x] Every SKIP has a reason and was surfaced. No command was skipped; the backend did not change, so
      `test:db` re-ran only as a regression check.

## Iron rules

- [x] No new dependency (native `<select>`).
- [x] No secrets logged or stored client-side.
- [x] Server remains the authority; UI role checks are convenience only.
- [x] Tests cover success, failure and the role-visibility matrix.
- [x] Design-system doc documents `select-field` and its states.

## Sign-off

- Implementer: orchestrator, 2026-11-12
- Validator: orchestrator (commands run directly), 2026-11-12
- Reviewer: `reviewer` subagent - PASS, no blockers; four SHOULD FIX items applied
- User: approved 2026-11-12
