# Phase 2: Projects UI

**Status:** awaiting_approval
**Depends on:** Phase 1

## Goal

The workspace detail page shows a Projects section with a status filter, an admin create form and
archive/restore actions. A project detail route shows one project. Plain members see the list and
detail without mutation controls.

## Files

### Create

- `frontend/src/app/core/projects/project.models.ts`
- `frontend/src/app/core/projects/project-errors.ts`
- `frontend/src/app/core/projects/project.service.ts`
- `frontend/src/app/core/projects/project.service.spec.ts`
- `frontend/src/app/features/projects/project-detail-page/`
- `frontend/src/app/features/projects/project-list-section/` (or an equivalent focused component)
- `frontend/src/app/features/projects/project-form/` if the form is extracted

### Modify

- `frontend/src/app/features/workspaces/workspace-detail-page/` — add the Projects section.
- `frontend/src/app/app.routes.ts` — add the project detail route under the auth guard.

### Do not touch

- `frontend/src/app/core/workspaces/` except reading it for patterns.
- Design tokens; reuse existing ones.

## Requirements

- Projects section lists active projects by default, with an Active/Archived/All filter.
- `ADMIN`/`OWNER` see a create form and archive/restore controls; `MEMBER` does not.
- Loading, empty, error and success states are handled for every request.
- Project detail shows name, description, status and dates.
- Archive and restore ask for confirmation and refresh the list.
- Mutations are hidden for UX only; the API remains authoritative.

## Acceptance criteria

- [ ] The workspace detail page shows projects and the status filter works.
- [ ] Create, archive and restore work for an admin and refresh the list.
- [ ] A member sees no mutation controls.
- [ ] The project detail route loads by id and handles 404.
- [ ] Accessible labels, focus and error announcements follow the design system.
- [ ] Specs cover the service and the page states.

## Validation

```text
npm test
npm run build
```

## Notes for the implementer

- Mirror `core/workspaces/` for models, errors and the HTTP service.
- Reuse `text-field`, `select-field`, `button` and the existing error-callout pattern.
- Read the workspace id and project id from the route snapshot, as the workspace detail page does.
