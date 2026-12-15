# Phase 6: Documentation and final validation

**Status:** pending
**Depends on:** Phase 5

## Goal

After this phase the account lifecycle is documented at the same depth as the earlier milestones:
an ADR explains the security and email-transport decisions, architecture and API documents describe
the flows, a learning note teaches the concepts, and an M13 QA guide records what was actually run.
The full validation gate and the manual browser checks are executed, with every gap listed.

## Files

### Create

- `docs/decisions/0013-account-lifecycle-and-invitations.md` — ADR.
- `docs/learning/15-account-lifecycle.md` — narrative learning note.
- `docs/learning/15-exercises.md` — practical exercises with answers/checks.
- `docs/qa/M13-account-lifecycle-and-invitations.md` — QA guide from
  `docs/qa/_template.md`.

### Modify

- `docs/architecture.md` — registration, verification, login gate, invitation and acceptance flows;
  the email transport seam; where tokens live.
- `docs/api-conventions.md` — `202` generic responses, `403 EMAIL_NOT_VERIFIED`,
  `409`/`410` invitation states, `503 EMAIL_UNAVAILABLE`, the dev outbox path and its environment
  restriction.
- `docs/permissions.md` — invitation permissions, grant rules and inviter re-check.
- `docs/testing.md` — the new database test file, the Playwright journeys, outbox-based link
  retrieval and limiter considerations.
- `docs/design-system.md` — only if the shared auth shell or invitation panel introduces a reusable
  pattern/variant worth recording.
- `README.md` — account lifecycle summary, setup notes for `EMAIL_TRANSPORT`/outbox, the
  development-only outbox warning, updated roadmap and M13 row.
- `docs/qa/README.md` — add the M13 guide to the index.
- `docs/learning/README.md` — add lesson 15 to the index.
- `docs/specs/SPEC-009-account-lifecycle-and-invitations/SPEC.md` — phase statuses and any
  resolved open decisions.
- `docs/specs/SPEC-009-account-lifecycle-and-invitations/PROGRESS.md` — all phase evidence and final
  status.
- The per-phase files and checklists as each phase is completed.

### Do not touch

- Application source, schema, migrations or tests, unless final validation finds a real defect; that
  fix is reported as a separate change with its own evidence.
- An applied migration.
- Existing ADRs; supersede or link them instead of rewriting them.
- `.env`, `.env.production` or credentials.

## Requirements

### ADR 0013

Record at least:

- Context: no registration, no proof of email ownership, invitations need new accounts, no email
  provider approved.
- Decisions: opaque 256-bit verification tokens hashed with SHA-256 at rest; 24h TTL; fragment
  links; generic `202` for registration/resend; password-first `403` login gate; no session from
  verification; `EmailTransport` seam with dev outbox and production `none` (`503`); invitation
  bound to authenticated email with an id locator instead of a token; inviter authority re-checked
  at acceptance; one current invitation row; transactional idempotent acceptance; migration
  backfill of pre-existing accounts.
- Alternatives considered and rejected: auto-login after verification; invitation token in the
  link (unnecessary once acceptance is email-bound); storing raw tokens; sending mail in the
  request path without a transport boundary; locking out pre-existing accounts.
- Consequences and limits: production registration/invitations are unavailable until a provider is
  approved; no password reset; expired invitation rows accumulate until reused; rate limiters are
  in-memory; residual registration timing differences; outbox is development-only and unauthenticated.

### Learning note 15

Teach, in plain language, with small diagrams where useful:

- What "proving you control an email" means and why an unguessable token is a credential while a
  row id is not.
- Why tokens are hashed at rest but passwords need slow hashing.
- Why URLs fragments are safer for one-time tokens than query strings.
- Why registration/resend should not reveal whether an account exists, and what timing does to that
  promise.
- Why verification does not create a session.
- Why an invitation is authorized by the authenticated email and why the inviter is re-checked.
- Why the email transport is an interface and what changes when a provider is added.
- How the pieces flow from the browser through Express, Prisma and PostgreSQL.

### QA guide

Use the template. Cover setup, test data, happy paths, negative and authorization cases, API checks
(including production `503`/`404`), accessibility checks, cleanup, known gaps and an evidence log.
The guide must include:

- register → outbox link → verify → sign in;
- duplicate and unverified re-registration (same `202`);
- unverified login `403` and resend;
- expired/reused verification token;
- invite new address → register → verify → accept;
- invitation inbox accept/decline;
- wrong-account acceptance refused;
- demoted/removed inviter acceptance refused;
- non-admin cannot reach invitation management;
- production configuration returns `503` for mail-dependent endpoints and `404` for the outbox;
- the remaining gaps (real email provider, production delivery, password reset, multi-instance rate
  limit) as `SKIP` with reasons.

Only cases actually executed are `PASS`/`FAIL`. Unrun cases stay `NOT RUN`; the status is
`passed with gaps` if any SKIP remains.

### Final validation

- Run the complete validation list in order and record exact output (test counts, build result,
  E2E pass count and durations).
- Run `npm run test:db -w backend` and `npm run e2e` (and a second E2E run if Phase 5 found value in
  it).
- Walk the QA guide against the real stack with the development outbox; record the date, commit and
  results.
- Check documentation links added or changed in this milestone resolve to existing files.
- Confirm `git status` contains no `.env`, generated client, report artifacts or secrets.
- Confirm no applied migration differs from the committed file.

## Acceptance criteria

- [ ] ADR 0013 exists and covers context, decision, alternatives and consequences.
- [ ] Architecture, API conventions, permissions, testing, README and indexes are updated and
      accurate to the implemented behavior.
- [ ] Learning note 15 and exercises exist and are linked from the learning README.
- [ ] M13 QA guide exists, follows the template, and is indexed from `docs/qa/README.md`.
- [ ] Every QA case has a real result; unrun cases and SKIPs have explicit reasons.
- [ ] Full validation gate passes and exact results are recorded in `PROGRESS.md`.
- [ ] Both browser journeys pass in Chromium; manual QA records what was actually clicked.
- [ ] No secret, token, link or `.env` file is committed.
- [ ] Final overall status is `awaiting_approval` with all phase evidence present.

## Validation

The orchestration validation list, then:

```text
npm run test:db -w backend
npm run e2e
```

Plus the manual QA cases in the guide, including one run with production-like environment values to
confirm `503 EMAIL_UNAVAILABLE` and `404` for the outbox. Record what was run and what was not; do
not upgrade a `NOT RUN` to `PASS` without evidence.

## Notes for the implementer

- Read `docs/specs/SPEC-008-e2e-and-ci/` and `docs/qa/M12-e2e-and-ci.md` for the established tone
  and evidence style.
- Write the ADR from the implementation as it actually is, not from this plan. If an open decision
  in `SPEC.md` changed during implementation, update the spec and say so.
- Keep the QA guide runnable by someone with Node, Docker and a browser; include the exact outbox
  URL and how to read a link.
- Keep the README's roadmap table consistent with its surrounding formatting.
- Do not claim CI green until a GitHub Actions run actually completes after this milestone is
  pushed.
