# Phase 3: Docs and QA

**Status:** awaiting_approval
**Depends on:** Phases 1 and 2

## Goal

Document the dashboard contract, aggregation rules and UI composition, and leave a runnable QA guide
with an evidence log.

## Files

### Create

- `docs/qa/M9-dashboard.md`
- `docs/learning/11-dashboard-aggregation.md`
- `docs/learning/11-exercises.md`

### Modify

- `docs/architecture.md`
- `docs/api-conventions.md`
- `docs/design-system.md`
- `docs/qa/README.md`
- `docs/learning/README.md`
- `README.md`

## Requirements

- The API doc lists the endpoint, response shape, exclusions and status codes.
- Architecture explains the single-snapshot aggregation and the archived/deleted rules.
- Design system documents the stat-card and recent-task composition.
- The learning note explains `groupBy`, relation filters, UTC day boundaries and why no migration or
  cache was added.
- The QA guide covers setup, happy paths, empty/loading/error states, overdue, exclusions, API scope
  refusals and cleanup.

## Acceptance criteria

- [ ] Documentation describes only behavior that ran and passed.
- [ ] The QA guide follows `docs/qa/_template.md` and leaves unrun UI cases as `NOT RUN`.
- [ ] The API QA script output is recorded.
- [ ] README and both indexes link the new documents.

## Validation

```text
npm run format:check
npm run test:db -w backend
API QA script
```
