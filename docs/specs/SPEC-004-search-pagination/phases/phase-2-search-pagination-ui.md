# Phase 2: Search and pagination UI

**Status:** awaiting_approval
**Depends on:** Phase 1

## Goal

The projects section and the tasks section gain a debounced search field and a **Load more** control,
without losing the loaded window when a row is created, changed, archived or deleted.

## Files

### Modify

- `frontend/src/app/core/projects/project.models.ts`
- `frontend/src/app/core/projects/project.service.ts`
- `frontend/src/app/core/projects/project.service.spec.ts`
- `frontend/src/app/core/tasks/task.models.ts`
- `frontend/src/app/core/tasks/task.service.ts`
- `frontend/src/app/core/tasks/task.service.spec.ts`
- `frontend/src/app/features/projects/project-list-section/` (TS, HTML, spec)
- `frontend/src/app/features/tasks/task-list-section/` (TS, HTML, spec)
- `frontend/src/app/features/projects/project-detail-page/project-detail-page.spec.ts` if the task
  service mock shape changes.

### Do not touch

- Design tokens and shared primitives; reuse `wn-text-field` and `wn-button`.

## Requirements

- A search field filters the list after a short debounce (300 ms) and resets the cursor.
- Changing an existing filter resets the cursor and the loaded window.
- **Load more** fetches the next page and appends it; it is hidden when `nextCursor` is `null`.
- Create resets filters/search and reloads the first page.
- Update, archive, restore and delete refetch the currently loaded window, not just page one.
- Empty copy distinguishes "nothing yet" from "nothing matches".
- Loading-more state disables the button and is announced politely.

## Acceptance criteria

- [ ] Searching narrows both lists and clearing it restores them.
- [ ] Load more appends without duplicates and disappears at the end.
- [ ] A status/priority/assignee change resets the list to its first page.
- [ ] Create shows the new row; update and delete keep the loaded window stable.
- [ ] Empty and error states still work.
- [ ] Specs cover the service page shape, debounce, Load more and mutations.

## Validation

```text
npm run typecheck
npm run lint
npm test
npm run build
```
