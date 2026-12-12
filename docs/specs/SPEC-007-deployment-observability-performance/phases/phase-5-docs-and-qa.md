# Phase 5: Docs, ADRs, learning note and QA

**Status:** validated
**Depends on:** Phases 1–4

## Goal

Leave a future reader — including the developer six months from now — with an accurate account of
how WorkNest is deployed, how a request is traced, what the baseline measured, and what is still
deliberately missing. Validate the whole milestone and record the evidence.

## Files

### Create

- `docs/decisions/0010-production-topology-and-migrations.md`
- `docs/decisions/0011-request-logging-and-correlation.md`
- `docs/observability.md`
- `docs/learning/13-deployment-and-observability.md`
- `docs/learning/13-exercises.md`
- `docs/qa/M11-deployment-observability.md`

### Modify

- `docs/architecture.md` — deployment topology, request logging, proxy boundary.
- `docs/decisions/README.md` — index ADRs 0010 and 0011.
- `docs/learning/README.md` — index note 13 and exercises.
- `docs/qa/README.md` — index the M11 guide.
- `README.md` — production quick start and scripts.
- `docs/specs/SPEC-007-.../SPEC.md` and `PROGRESS.md` — final status and evidence.
- Every phase file and checklist status.

### Do not touch

- Application behavior. This phase documents what was verified; it does not add features.

## Requirements

- ADR 0010 records: one nginx origin, one API, one-shot migration stage, why the API is unpublished,
  and the consequences for cookies.
- ADR 0011 records: request id generation/trust, the one-line JSON logger, redaction, healthcheck
  exclusion, and the pino trigger.
- `docs/deployment.md` is runnable: prerequisites, env creation, build, start, verify, logs, backup
  note, rollback, and the local HTTP/TLS limitation.
- `docs/observability.md` explains what to look at, the fields, correlation, what is intentionally not
  logged, and what to do with an id from a user report.
- `docs/performance.md` states the dataset, commands, environment, p50/p95/p99/RPS, plans and index
  decision.
- Learning note 13 uses the concept → plan → code → verification → review structure and links the
  exercises.
- The QA guide covers setup, happy paths, negative/authorization cases, the image audit, the load
  run, and keeps unrun browser/TLS cases `NOT RUN`.
- README links the deployment, observability, performance docs and the M11 QA guide.
- `docs/architecture.md` no longer says deployment is open; it describes the actual topology.

## Acceptance criteria

- [x] All documents link to each other without dead paths.
- [x] Every recorded result was actually run, with date and command.
- [x] Unrun cases are `NOT RUN`; every SKIP names the reason.
- [x] ADR index and learning/QA indexes include the new entries.
- [x] Full validation passes and the output is recorded in `PROGRESS.md`.
- [x] `docs/architecture.md` and README match the implemented topology.

## Validation

Every command in the orchestration skill's "Validation commands" list, in order, plus:

```text
npm run test:db -w backend
docker compose --env-file .env.production.example -f compose.prod.yaml config
docker build --target runtime -f backend/Dockerfile -t worknest-api:check .
docker build -f frontend/Dockerfile -t worknest-web:check .
```

## Notes for the implementer

- The docs describe verified behavior. If a command could not run, write the attempted command and
  the blocker; do not write a plausible result.
- Keep the ADRs short: context, decision, alternatives, consequences.
- The learning note should explain why same-origin matters for cookies, what a request id is for, and
  why a baseline needs a fixed dataset.
- The QA guide's evidence log is the record; a case without an entry stays `NOT RUN`.
