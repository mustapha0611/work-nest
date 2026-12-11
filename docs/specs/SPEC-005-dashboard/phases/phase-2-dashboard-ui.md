# Phase 2: Dashboard UI

**Status:** awaiting_approval
**Depends on:** Phase 1

## Goal

The workspace detail page opens with a dashboard: compact project and task counts plus the five most
recent tasks, with links into their projects.

## Files

### Create

- `frontend/src/app/core/dashboard/dashboard.models.ts`
- `frontend/src/app/core/dashboard/dashboard.service.ts`
- `frontend/src/app/features/dashboard/dashboard-section/dashboard-section.ts`
- `frontend/src/app/features/dashboard/dashboard-section/dashboard-section.html`
- `frontend/src/app/features/dashboard/dashboard-section/dashboard-section.css`
- `frontend/src/app/features/dashboard/dashboard-section/dashboard-section.spec.ts`

### Modify

- `frontend/src/app/features/workspaces/workspace-detail-page/workspace-detail-page.ts`
- `frontend/src/app/features/workspaces/workspace-detail-page/workspace-detail-page.html`
- `frontend/src/app/features/workspaces/workspace-detail-page/workspace-detail-page.spec.ts`

## Requirements

- `DashboardService.get(workspaceId)` calls the new endpoint and returns the `dashboard` payload.
- The section owns its request and states: loading, error with retry, and empty recent tasks.
- Six stat cards: active projects, archived projects, to do, in progress, done, overdue. The overdue
  card uses the danger tone and its label says "Overdue", so colour is not the only signal.
- Recent tasks show title, project name, status badge, priority, assignee and due date. An `Overdue`
  badge appears for a non-done task whose due date is before today. The card links to its project
  detail route.
- Reuse `wn-badge`, `wn-button` and existing design tokens; no new primitive.
- The workspace page renders the section between the header and the members panel.

## Acceptance criteria

- [ ] The section asks for the route workspace id once on load.
- [ ] Loading, error + retry, empty and populated states render correctly.
- [ ] Overdue is shown and counted consistently with the API's UTC rule.
- [ ] Recent-task links point to `/workspaces/:workspaceId/projects/:projectId`.
- [ ] The page spec provides a dashboard mock; no real HTTP runs in tests.
- [ ] `npm test`, `npm run build` and `npm run lint` pass.

## Validation

```text
npm run typecheck
npm run lint -w frontend
npm test -w frontend
npm run build -w frontend
```
