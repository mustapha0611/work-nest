# Phase 4: Documentation, ADR and QA

**Status:** pending
**Depends on:** Phases 1–3

## Goal

Leave the reasoning and the evidence behind: why the suite is shaped this way, how to run it, what CI
does and does not prove, and which browser paths are still manual. Validate the whole milestone and
record exact results.

## Files

### Create

- `docs/decisions/0012-e2e-testing-and-ci.md` — browser suite scope, isolation, and CI trade-offs.
- `docs/testing.md` — test layers, commands, data isolation, flake policy, CI map.
- `docs/learning/14-e2e-and-ci.md` — concept, code, verification and review.
- `docs/learning/14-exercises.md` — exercises and understanding questions.
- `docs/qa/M12-e2e-and-ci.md` — guide from the QA template.

### Modify

- `README.md` — testing section, CI status, scripts, roadmap.
- `docs/architecture.md` — test topology and CI boundary.
- `docs/decisions/README.md`, `docs/learning/README.md`, `docs/qa/README.md` — index entries.
- `docs/specs/SPEC-008-e2e-and-ci/SPEC.md`, `PROGRESS.md`, every phase file and checklist.

### Do not touch

- Application behavior, schema, migrations, or test assertions.

## Requirements

- ADR 0012 records: Chromium-only, one worker, development cookie over HTTP, dedicated `_test`
  database, storage state, no retries, and the GitHub Actions shape.
- `docs/testing.md` explains each test layer and when to use it, with runnable commands.
- Learning note 14 explains why a unit test cannot prove cookie/guard behavior and why E2E data must
  be isolated.
- The QA guide names every manual case that remains, including TLS, Firefox/WebKit and automated
  accessibility.
- README and architecture no longer describe testing or CI as future work.
- Every status and checklist reflects what actually ran.

## Acceptance criteria

- [ ] All new documents are indexed and have no dead relative links.
- [ ] ADR 0012 matches the implemented suite and workflow.
- [ ] The QA guide keeps unrun cases `NOT RUN` with a reason.
- [ ] Full validation passes; the GitHub Actions result is recorded or marked `NOT RUN`.
- [ ] README, architecture and roadmap match the implementation.

## Validation

```text
npm run format:check
npm run typecheck
npm run lint
npm test
npm run test:db -w backend
npm run build
npm run e2e
```

Plus a relative-link check over the new and changed docs.

## Notes for the implementer

- Do not claim the CI workflow passed unless a GitHub Actions run was observed. A local green suite
  proves the commands, not the workflow.
- Keep the learning note focused on one transferable idea: browser tests prove integration seams that
  unit tests cannot.
