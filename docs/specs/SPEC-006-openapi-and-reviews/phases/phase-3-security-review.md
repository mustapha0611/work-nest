# Phase 3: Security review and fixes

**Status:** awaiting_approval
**Depends on:** Phase 1 (the OpenAPI document helps enumerate the surface)

## Goal

A written security review covers the assets, trust boundaries, authentication, authorization,
input handling, secrets, headers, CORS, rate limiting, logging and dependencies. Findings are
severity-ranked, fixes that belong to M10 are implemented with tests, and deferred findings say what
would justify the work.

## Files

### Create

- `docs/reviews/security-M10.md`

### Modify (only for accepted findings)

- The smallest backend/frontend files a finding requires.
- The matching tests.

### Do not touch

- Deployment, Docker, hosting or logging-shipping work (M11).
- Auth strategy or session design without a separate decision and approval.

## Requirements

- Inventory assets (accounts, sessions, workspace data, credentials), actors (anonymous, member,
  admin, owner, outsider), and trust boundaries (browser, proxy, API, database).
- Verify by code reading and tests: password hashing, session token storage/expiry/revocation,
  cookie flags, CSRF posture, CORS allowlist, security headers, rate limits, body size limits,
  validation at the boundary, cross-workspace 404s, role gates and last-owner protection.
- Review error messages and logs for leaked secrets or internal details.
- Run `npm audit --omit=dev` and record the actual result. Do not run `npm audit fix` blindly.
- Classify each finding `Critical` / `High` / `Medium` / `Low` / `Info`, with impact, evidence and
  remediation. A deferred finding states the trigger that would make it urgent.
- Implement fixes for findings that are in scope and low-risk in this milestone; add a test for each
  fix. If a fix needs a design change or a dependency, leave it as a `CONCERN` and ask.
- Re-run the relevant tests after fixes.

## Acceptance criteria

- [x] The review names the assets, actors and boundaries it considered.
- [x] Authentication, authorization, input, secrets, headers, CORS, rate limiting and dependencies
      are each explicitly covered.
- [x] Every finding has severity, impact, evidence and remediation.
- [x] In-scope fixes have tests; deferred findings have a trigger.
- [x] `npm audit --omit=dev` output is quoted, not summarized away.
- [x] No secret or token appears in the review.

## Validation

```text
npm run typecheck
npm run lint
npm test
npm run build
npm run test:db -w backend
npm audit --omit=dev
```

## Notes for the implementer

- Load `auth-security-review` and follow its checklist.
- This is a scoped review, not a certification. Say so in the document.
- Do not log in to the database with real credentials or print `.env` values.
