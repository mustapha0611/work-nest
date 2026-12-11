# SPEC-005: Workspace dashboard

**Status:** Awaiting approval (2026-12-11)
**Created:** 2026-12-11
**Owner:** orchestrator

## Problem

The brief's next functional item is a dashboard with useful counts and recent tasks. A workspace
detail page currently shows the header, members and projects, but a member has to open each project
to learn what is in flight or what is late. M9 adds a read-only overview at the top of the workspace
page.

## Scope

### In scope

- `GET /api/workspaces/:workspaceId/dashboard`, behind the existing session and membership gates.
- Project counts: active and archived.
- Task counts across active projects: `todo`, `inProgress`, `done`, `overdue`.
- Five most recent non-deleted tasks across active projects, each with its project name, status,
  priority, due date and assignee.
- An Angular dashboard section on the workspace detail page with stat cards and a recent-task list,
  including loading, error, empty and overdue states.
- Database tests, frontend specs, docs, learning note 11 and an M9 QA guide.

### Out of scope

- A separate `/dashboard` route, favourites, charts, trend history, or per-member workload.
- Counts for archived projects' tasks. Archived work is history, not live work.
- Customisable widgets, drag-and-drop, or caching.
- Full task edit UI, comments and attachments, still deferred from M7/M8.

## Iron rules

1. The membership gate's `workspaceId` is the only scope. A caller can never request another
   workspace's dashboard.
2. Archived projects and soft-deleted tasks are excluded from live task counts and recent tasks. The
   project count still reports how many archived projects exist.
3. `overdue` means `status != DONE` and `dueDate < today (UTC)`. Today's due date is not overdue.
4. Recent tasks are the five newest by `id desc` (UUID v7 is creation-ordered), so the order is stable.
5. No Prisma migration. The dashboard reads existing rows and indexes.
6. The endpoint is read-only and uses `MEMBER` as its minimum role.

## Phases

| Phase | Goal                                       | Files                                                                          | Status    |
| ----- | ------------------------------------------ | ------------------------------------------------------------------------------ | --------- |
| 1     | Dashboard endpoint and scoped aggregation  | `backend/src/modules/workspaces/*`, `backend/src/test/db/dashboard.db.test.ts` | validated |
| 2     | Dashboard section on the workspace page    | `core/dashboard/*`, `features/dashboard/*`, workspace detail page              | validated |
| 3     | Docs, learning note 11 and the M9 QA guide | `docs/`                                                                        | validated |

## Validation

```text
npm run typecheck
npm run lint
npm test
npm run build
npm run format:check
npm run test:db -w backend
```

## Decisions and open questions

- **One endpoint, not three.** Counts and recent tasks describe the same snapshot; one request keeps
  the page fast and avoids three loading states. A `$transaction` with read queries gives one
  consistent view.
- **Archived projects are excluded from live task numbers.** Their tasks are deliberately still
  readable through the project route, but counting them as live work would overstate the dashboard.
- **Recent means newest, not most recently updated.** `id desc` matches the list contract and needs
  no extra sort column or index.
- **UTC day boundary.** `dueDate` is stored at UTC midnight, so "today" is computed in UTC too. Using
  the viewer's local midnight would make the same task overdue for one member and not another.
