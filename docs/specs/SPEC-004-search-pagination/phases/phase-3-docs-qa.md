# Phase 3: Docs and QA

**Status:** awaiting_approval
**Depends on:** Phases 1 and 2

## Goal

The list contract, pagination strategy and UI pattern are documented, and an executable M8 QA guide
exists with the API script verified and UI cases marked `NOT RUN`.

## Files

### Create

- `docs/qa/M8-search-pagination.md`
- `docs/learning/10-search-and-cursor-pagination.md`
- `docs/learning/10-exercises.md`

### Modify

- `docs/api-conventions.md` — list parameters and `nextCursor`.
- `docs/architecture.md` — pagination strategy, no new index yet.
- `docs/design-system.md` — search + Load more pattern.
- `docs/learning/README.md` — index entry.
- `README.md` — usage and roadmap.
- `docs/specs/SPEC-004-search-pagination/PROGRESS.md` and checklists.

## Requirements

- Docs describe only verified behavior.
- The API script runs under Windows PowerShell 5.1 and its results are recorded.
- Every SKIP names what was not run and why.

## Acceptance criteria

- [ ] API conventions document `q`, `limit`, `cursor` and `nextCursor` for both lists.
- [ ] Architecture explains keyset pagination and the deferred search index.
- [ ] Learning note explains cursors, UUID v7 ordering and debounce.
- [ ] QA guide has setup, UI cases, API checks, accessibility, cleanup and evidence.
- [ ] All validation commands pass.

## Validation

```text
npm run typecheck
npm run lint
npm test
npm run build
npm run format:check
npm run test:db -w backend
```
