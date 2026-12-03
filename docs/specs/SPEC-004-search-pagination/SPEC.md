# SPEC-004: Search and pagination

**Status:** Awaiting approval (2026-12-03)
**Created:** 2026-12-03
**Owner:** orchestrator

## Problem

M6 and M7 list projects and tasks but stop at a hard cap of 100 with no way to find one item among
many. The brief's next functional item is "search/filter and paginate project/task lists". A small
team already filters by status, priority and assignee; this milestone adds text search and stable
paging so the API stops returning an unbounded (but truncated) list.

## Scope

### In scope

- `q` search on project lists (name, description) and task lists (title, description),
  case-insensitive.
- Cursor pagination for both lists: `limit` (default 20, max 100) and `cursor` (last id).
- Responses gain `nextCursor`; `projects` / `tasks` arrays keep their names.
- Angular search fields with a short debounce and a **Load more** control.
- Mutation handling that preserves the currently loaded window instead of jumping to page one.
- Database tests, frontend specs, docs, learning note 10 and an M8 QA guide.

### Out of scope

- Full-text search ranking, fuzzy matching, and trigram indexes.
- Offset/page-number pagination and total counts.
- Saved filters, sorting controls, and cross-resource search.
- Full task edit UI (still deferred from M7).

## Iron rules

1. Pagination and search narrow an authorised set; they never widen it. The workspace/project scope
   is applied first.
2. A cursor is an id, not an offset. Order by `id desc` (UUID v7 is creation-ordered) and page with
   `id < cursor`, so inserts and deletes cannot duplicate or skip rows.
3. `limit` is validated (1–100) and defaults to 20; the server never trusts a client page size.
4. `q` is trimmed, 1–100 characters, and applied case-insensitively on the server.
5. Changing a filter or the search resets the cursor; an unknown cursor is a position, never access.
6. No Prisma migration. Existing indexes still serve the scoped queries; a search index is deferred
   until measured.

## Phases

| Phase | Goal                                                 | Files                                                                    | Status  |
| ----- | ---------------------------------------------------- | ------------------------------------------------------------------------ | ------- |
| 1     | Search and cursor pagination in both list APIs       | `backend/src/lib/pagination.ts`, projects/tasks schemas, services, tests | pending |
| 2     | Search fields and Load more in both Angular sections | `core/projects`, `core/tasks`, feature sections and specs                | pending |
| 3     | Docs, learning note 10 and the M8 QA guide           | `docs/`                                                                  | pending |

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

- **Cursor, not offset.** Offset paging drifts when a row is inserted or deleted between requests:
  it can show a duplicate or skip an item. A keyset cursor (`id < lastId`) is stable and needs no
  count query.
- **Order by `id desc`.** Primary keys are UUID v7, so id order is creation order and the cursor is
  a single unique column. This replaces `createdAt desc`, which could tie within a millisecond.
- **Search is `contains` with `mode: 'insensitive'`.** That is correct and simple for small teams. A
  leading-wildcard `contains` cannot use a btree index; a `pg_trgm` index is a Later step justified
  by measured slow queries, not added now.
- **`nextCursor` is the last returned id, or `null`.** The server fetches `limit + 1` rows to know
  whether another page exists without a count.
