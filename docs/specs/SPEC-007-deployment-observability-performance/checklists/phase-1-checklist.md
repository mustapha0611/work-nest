# Phase 1 checklist

## Files

- [x] Only the files declared in the phase were created or modified.
- [x] `.env.production.example` is tracked and contains placeholders only.
- [x] No `.env` file, key or password is present in an image or the diff.

## Behavior

- [x] The API runtime image starts without a `.env` file.
- [x] The runtime image contains no Prisma CLI, `@prisma/config` or `effect`.
- [x] The migration job runs once and the API starts only after it succeeds.
- [x] nginx serves the SPA fallback and proxies `/api` on the same origin.
- [x] `TRUST_PROXY` is a hop count; `true` and out-of-range values fail startup.

## Validation

- [x] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [x] `docker compose ... config` passes.
- [x] Both images build, or the failure is recorded as a SKIP with the attempted command.
- [x] The runtime dependency audit prints `runtime dependency audit OK`.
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
