# Phase 2 checklist

## Files

- [x] Only the declared dashboard, workspace page and spec files changed.
- [x] No new dependency or UI primitive.

## Behavior

- [x] The dashboard requests the workspace id once on load.
- [x] Loading, error + retry, empty and populated states all render.
- [x] Counts cover projects, to do, in progress, done and overdue.
- [x] Overdue uses the same non-done, before-today-UTC rule as the API.
- [x] Recent tasks show project name, status, priority, assignee and due date.
- [x] Each recent task links to its project detail route.
- [x] The workspace page spec mocks `DashboardService`.

## Accessibility

- [x] The section has a heading and a labelled region.
- [x] Status is conveyed by text, not colour alone.
- [x] Links are keyboard reachable and visibly focusable.
- [x] Loading is announced politely; errors use `role="alert"`.

## Validation

- [x] `npm run typecheck` passes.
- [x] `npm run lint` passes.
- [x] `npm test` passes with the new specs.
- [x] `npm run build` passes.

## Iron rules

- [x] No test was weakened.
- [x] No secret or unnecessary personal data rendered.

## Sign-off

- Implementer: orchestrator 2026-12-11
- Validator: orchestrator 2026-12-11
- Reviewer: orchestrator 2026-12-11
- User: pending approval
