# SPEC-001: Workspaces, membership and roles

**Status:** Complete (2026-11-30)
**Created:** 2026-11-10
**Owner:** Project owner

## Problem

M4 can answer "who are you" but not "may you touch this row". There is no product API and no
tenant boundary: the `Workspace`, `Membership` and `Role` tables exist from M3 but nothing reads
them. Without a workspace boundary, every later feature (projects, tasks) would have to invent its
own authorization, and a single missed check would leak data across teams.

## Scope

### In scope

- Workspace API: list my workspaces, create a workspace (creator becomes `OWNER`), read one.
- Membership API: list members, add an existing account by email, change a role, remove a member or
  leave.
- One server-side authorization gate for workspace-scoped routes, plus a documented permission
  matrix.
- Angular workspace list + create form, workspace screen with a members panel, role-aware controls.
- A reusable `select-field` primitive for role selection.
- Documentation: permissions matrix, ADR 0008, API conventions, architecture, design system,
  learning notes.

### Out of scope

- Registration, email invitations and pending-invite tokens (deferred; a member must already have an
  account).
- Workspace rename, slug editing, delete/archive and settings screens.
- Projects and tasks.
- Pagination and search for workspace/member lists (noted as Next, not needed at this scale).
- Any Prisma schema change or migration. The M3 schema is sufficient; if a phase believes otherwise
  it must stop and ask.

## Iron rules

1. Every workspace route resolves membership on the server. A client-supplied `workspaceId` is never
   trusted as proof of access.
2. A signed-in non-member gets `404 WORKSPACE_NOT_FOUND`, never `403`, so workspace ids cannot be
   probed. `403 FORBIDDEN` is only for members whose role is too low.
3. Strict role hierarchy: act on roles ranked below yours; grant roles ranked below yours, except an
   `OWNER` may grant `OWNER`. `ADMIN` manages `MEMBER`s only.
4. A workspace always keeps at least one `OWNER`; the last owner cannot leave or be removed
   (`409 LAST_OWNER`). Demotion is refused earlier because nobody may change their own role (`403`);
   the service keeps a demotion guard as defence in depth for a future ownership-transfer flow.
5. Client-side role checks are UX only. Tests must prove the server refuses the action directly.
6. No new dependency, no migration, no change to `package.json` or lockfiles.
7. No hard deletes of workspace data: removing a membership removes the relation, nothing else.

## Phases

| Phase | Goal                                                                          | Files                                                                                                                                                                                                           | Status              |
| ----- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1     | Tenancy gate, workspace create/list/detail API, permission matrix + ADR       | `backend/src/modules/workspaces/`, `backend/src/routes/index.ts`, `backend/src/types/express.d.ts`, `backend/src/test/db/workspaces.db.test.ts`, `docs/permissions.md`, ADR 0008, API conventions, architecture | approved            |
| 2     | Membership API with the full role matrix and last-owner rule                  | same module, tests, API conventions                                                                                                                                                                             | approved            |
| 3     | Workspace list, create form, routing, detail header; placeholder home removed | `frontend/src/app/core/workspaces/`, `frontend/src/app/features/workspaces/`, `app.routes.ts`                                                                                                                   | approved            |
| 4     | Members panel, role changes, leave; `select-field` primitive                  | `frontend/src/app/features/workspaces/`, `shared/ui/select-field/`, design system                                                                                                                               | approved            |
| 5     | Seed second account, README, learning notes, docs audit                       | `backend/prisma/seed.ts`, `README.md`, `docs/learning/`                                                                                                                                                         | pending (seed done) |

## Validation

Every command in the orchestration skill's "Validation commands" list, in that order. Phases 1, 2
and 5 also run the database suite, because they change API behavior against real tables:

```text
npm run test:db -w backend
```

Manual smoke (phase 5): `npm run dev`, sign in as `demo@worknest.local`, create a workspace, add
`teammate@worknest.local`, promote, remove. Report as SKIP with a reason if it is not performed.

## Decisions and open questions

- Floor: the planning conversation locked 404-for-non-members, strict hierarchy, and `/` as the
  workspace list. Recorded in ADR 0008.
- Open: workspace rename/settings and invitations are intentionally deferred to a later milestone.
- Open: the last-owner count-then-write check is not atomic under concurrency. Accepted for a
  single-process deployment; a database-level guard is a Later item.
