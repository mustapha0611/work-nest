# Phase 3 checklist

## Files

- [x] Only the listed frontend files changed; `features/home` and its spec are deleted.
- [x] No backend code, dependency, token or shared-UI file changed. The sole backend edit is the
      disclosed `seed.ts` addition (a phase-5 item pulled forward for manual testing).

## Behavior

- [x] The phase goal is met: `/` lists and creates, `/workspaces/:id` shows the header.
- [x] Loading, empty, error (with retry), not-found and success states are handled.
- [x] Signed-out users never reach these screens (authGuard).

## Validation

- [x] Every command in the orchestration skill's list passes - evidence in `PROGRESS.md`.
- [x] Every SKIP has a reason and was surfaced (no browser smoke yet; phase 5 owns it).

## Iron rules

- [x] No new dependency.
- [x] No secrets in code or storage; the session cookie stays HttpOnly and unread.
- [x] Authorization is not decided client-side; the page only renders what the API returns.
- [x] Tests cover success and failure; the deleted home spec is removed with its component.
- [x] Design-system or architecture docs updated if behavior changed.

## Sign-off

- Implementer: implementer agent, 2026-11-11
- Validator: orchestrator, 2026-11-12 (typecheck, lint, 75 frontend tests, build, format, 69 DB tests)
- Reviewer: reviewer agent, 2026-11-12 (FAIL -> fix -> PASS)
- User: approved 2026-11-12
