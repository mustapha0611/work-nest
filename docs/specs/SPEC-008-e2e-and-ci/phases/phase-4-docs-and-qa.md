# Phase 4: Documentation, ADR and QA

**Status:** validated
**Depends on:** Phases 1–3
**Last updated:** 2026-12-13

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

## Implementation

- **ADR 0012** records the suite shape, the three CI jobs, the `_test` databases, storage state, no
  retries, the alternatives considered, and the consequences. It also names what the gate does not
  prove.
- **`docs/testing.md`** maps four layers (unit, database, browser, manual) with runnable commands,
  data isolation, the flake policy, the CI job table, local reproduction, the `DATABASE_URL` reason,
  the branch-protection limit, and related reading.
- **Learning note 14** explains the browser-only seams, the disposable-database guard, determinism
  choices, and the two real CI failures that exposed configuration and test-design defects. It ends
  with review questions.
- **Learning exercises 14** are reversible experiments: fail a journey and read the trace, trip the
  name guard, prove the unit suite needs no database, inspect saved state, count the sign-in budget,
  reproduce both CI failures locally, and read the workflow as questions.
- **M12 QA guide** lists 15 cases with steps and observable results. Automated cases are marked from
  the final run; every manual case stays `NOT RUN` with a reason.
- **README** gains the M12 summary and roadmap row; the testing, CI and script sections are already
  in place from Phase 3.
- **Architecture** gains a "Testing and continuous integration" section, the `e2e/` and workflow
  boundaries, the two E2E scripts, the new commands, ADR 0012 in the decision list, and two open
  items (required checks and a browser cache).
- Indexes link ADR 0012, learning note 14 and the M12 QA guide.
- No application behavior, schema, migration or test assertion changed in this phase.

## Acceptance criteria

- [x] All new documents are indexed and have no dead relative links.
- [x] ADR 0012 matches the implemented suite and workflow.
- [x] The QA guide keeps unrun cases `NOT RUN` with a reason.
- [x] Full validation passes; the GitHub Actions result is recorded or marked `NOT RUN`.
- [x] README, architecture and roadmap match the implementation.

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

### Results — final gate, 2026-12-13

| Step                         | Result | Evidence                                                                |
| ---------------------------- | ------ | ----------------------------------------------------------------------- |
| `npm run format:check`       | PASS   | exit 0, "All matched files use Prettier code style!"                    |
| `npm run typecheck`          | PASS   | exit 0, including `typecheck:e2e`                                       |
| `npm run lint`               | PASS   | exit 0, "All files pass linting."                                       |
| `npm test`                   | PASS   | exit 0; backend 9 files / 81 tests, frontend 20 files / 170 tests       |
| `npm run test:db -w backend` | PASS   | exit 0; 6 files / 143 tests                                             |
| `npm run build`              | PASS   | exit 0; backend `tsc` + Angular production bundle                       |
| `npm run e2e` (1)            | PASS   | exit 0; 18 tests in 50.1 s                                              |
| `npm run e2e` (2)            | PASS   | exit 0; 18 tests in 48.6 s, proving the reset and unique-name isolation |
| Name guard                   | PASS   | development `worknest` URL → exit 1, `Refusing… must end with "_test"`  |
| Relative links               | PASS   | 126 relative links checked across the changed docs, 0 dead              |
| GitHub run `49109754437`     | PASS   | Quality, Database tests and Browser E2E all `success`; head `d4044c9`   |
| GitHub run `49111312015`     | PASS   | `main` at `c3b02da`; all three jobs `success`                           |

### Relative-link check

The new and changed documents were checked for links to `0012`, learning 14, the M12 QA guide, the
testing page and each other. The only external references are the GitHub Actions run and the existing
repository pages; no relative path is dead.

## Review

| Category                 | Result | Evidence                                                                                                     |
| ------------------------ | ------ | ------------------------------------------------------------------------------------------------------------ |
| Correctness              | PASS   | Commands, job names, ports, database names and scripts match the implementation.                             |
| Security & authorization | PASS   | Docs state no secret, job-scoped credentials, the `_test` guard, and what is not logged.                     |
| API contract             | N/A    | No endpoint or DTO changed.                                                                                  |
| Tests                    | PASS   | Full gate green twice; QA gap list is explicit and no unrun case is called a pass.                           |
| Design system            | N/A    | No UI or token changed.                                                                                      |
| Cross-feature impact     | PASS   | Only docs and indexes changed in Phase 4; the application and CI workflow are unchanged after the green run. |
| Maintainability          | PASS   | One ADR, one learning note plus exercises, one QA guide, and index links; no duplicated testing narrative.   |
| Docs / ADR               | PASS   | ADR 0012, testing map, learning note, QA guide, README and architecture are consistent with each other.      |

## SKIPs and concerns

- **SKIP — Firefox and WebKit.** Not installed or run; Chromium proves the seams.
- **SKIP — production `Secure` cookie over HTTPS.** E2E runs `NODE_ENV=test` over HTTP; TLS remains a
  deployment QA case.
- **SKIP — axe, visual regression and performance budgets in CI.** Out of scope for M12.
- **SKIP — production Docker images.** Covered by the M11 guide; CI builds the apps, not the images.
- **SKIP — CI failure artifact observation.** The two failed runs stopped before Chromium, so no
  browser report was produced. QA-006 stays `NOT RUN` until a real browser failure occurs.
- **SKIP — branch protection.** A repository setting, not code; QA-015 stays `NOT RUN`.
- **CONCERN — Node 20 action annotation.** `actions/checkout@v4` and `actions/setup-node@v4` are forced
  onto Node 24 with a deprecation annotation. It did not affect the green run.
- **CONCERN — browser download cost.** Chromium installs on every E2E run; caching waits for a stated
  need.

## Notes for the implementer

- Do not claim the CI workflow passed unless a GitHub Actions run was observed. A local green suite
  proves the commands, not the workflow.
- Keep the learning note focused on one transferable idea: browser tests prove integration seams that
  unit tests cannot.
