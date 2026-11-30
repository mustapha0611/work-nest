# Phase 5: Seed account, README and learning record

**Status:** approved
**Depends on:** phase 1-4

## Goal

A second development account makes the membership flow demonstrable by hand, and the documentation
and learning notes describe M5 as it actually behaves. No product behavior changes in this phase.

## Files

### Create

- `docs/learning/07-workspaces-and-authorization.md`
- `docs/learning/07-exercises.md`

### Modify

- `backend/prisma/seed.ts` — add `teammate@worknest.local` with the existing demo password, same
  production guard, idempotent upsert
- `README.md` — status, signing-in section, project structure, roadmap table
- `docs/architecture.md` — final M5 wording if phases 1-2 left anything provisional
- `docs/design-system.md` — final `select-field` wording
- `docs/api-conventions.md` — final endpoint/error-code audit
- `docs/permissions.md` — mark every row implemented
- `docs/learning/README.md` — index the new file

### Do not touch

- Any file under `backend/src/`, `frontend/src/` (documentation-only phase)
- Migrations, dependencies, lockfiles

## Requirements

- Seed remains development-only and refuses `NODE_ENV=production`; it prints both accounts.
- README describes only implemented behavior, lists the new commands/flow, and does not promise
  invitations.
- Learning notes explain: authentication vs authorization, tenant boundary, 404-vs-403 trade-off,
  why the matrix lives on the server, the last-owner invariant, and the concurrency caveat.
- 2-4 exercises per file, answerable from the code.
- No doc claims a manual browser check that was not performed; mark unperformed checks as SKIP.

## Acceptance criteria

- [ ] `npm run db:seed -w backend` creates both accounts (validator runs it only if the brief allows;
      otherwise the seed change is verified by reading and by `test:db` remaining green).
- [ ] Every doc statement matches the code; no future-tense promises.
- [ ] Learning index links the new notes.

## Validation

All commands in the orchestration skill's list, plus `npm run test:db -w backend`.

## Notes for the implementer

This phase is deliberately documentation-heavy. Keep the voice of the existing docs: plain English,
short sections, explains "why" before "how". Do not restate the matrix verbatim in three files; link
to `docs/permissions.md` instead.
