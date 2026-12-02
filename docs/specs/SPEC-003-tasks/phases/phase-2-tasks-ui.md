# Phase 2: Tasks UI

**Status:** awaiting_approval
**Depends on:** Phase 1

## Goal

The project detail page shows the project's tasks with status, priority and assignee filters, a create
form, inline status/priority changes and a delete control for admins. Members see the same list and
can create and update, but cannot delete.

## Files

### Create

- `frontend/src/app/core/tasks/task.models.ts`
- `frontend/src/app/core/tasks/task-errors.ts`
- `frontend/src/app/core/tasks/task.service.ts`
- `frontend/src/app/core/tasks/task.service.spec.ts`
- `frontend/src/app/features/tasks/task-list-section/` (component, template, styles, spec)

### Modify

- `frontend/src/app/features/projects/project-detail-page/` — load the caller's role and render the
  tasks section.
- `frontend/src/app/features/projects/project-detail-page/project-detail-page.spec.ts` — provide the
  new dependencies.

### Do not touch

- `frontend/src/app/core/projects/` and the project list section, except reading them for patterns.
- Design tokens; reuse existing ones.

## Requirements

- The project detail page shows tasks for that project, newest first.
- Filters: status, priority and assignee (`Anyone`, `Me`, `Unassigned`, each member).
- `MEMBER`, `ADMIN` and `OWNER` can create tasks; the create form is visible to all.
- Inline status and priority selects update the task and refresh the row.
- Delete is visible only to `ADMIN`/`OWNER`, asks for confirmation and soft-deletes.
- Archived projects show the list but hide the create form and mutation controls.
- Loading, empty, error and success states are handled for every request.
- Accessible labels, focus and error announcements follow the design system.

## Acceptance criteria

- [x] The project detail page lists tasks and the three filters work.
- [x] Create works for a `MEMBER` and the new task appears in the list.
- [x] Inline status and priority changes persist after a reload.
- [x] Delete is hidden for a `MEMBER` and works for an `ADMIN`.
- [x] An archived project shows tasks read-only.
- [x] The 404 and error states for the project page still work.
- [x] Specs cover the service, the section and the page integration.

## Validation

```text
npm run typecheck
npm run lint
npm test
npm run build
```

## Notes for the implementer

- Mirror `core/projects/` for models, errors and the HTTP service.
- Reuse `text-field`, `select-field`, `button`, `badge` and the error-callout pattern.
- The assignee list comes from `WorkspaceService.getMembers(workspaceId)`; the caller is already a
  member, so that request is allowed.
- The project detail page needs the caller's role. Load the workspace with `WorkspaceService.get`;
  do not infer it from the project.
- A `<select>` inside `wn-select-field` needs an `[id]` binding, not a static `id`, so the host does
  not duplicate the id.
