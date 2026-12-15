# Phase 2: Registration and verification API

**Status:** pending
**Depends on:** Phase 1

## Goal

After this phase a person can create an account with `POST /api/auth/register`, receive a
verification link in the development outbox, verify the address with `POST /api/auth/verify-email`,
and sign in. An account that has not verified cannot sign in. The routes exist, are rate-limited,
are documented in OpenAPI and are covered by database tests. The UI still has no screen for them.

## Files

### Create

- `backend/src/modules/auth/account.service.ts` — registration, verification and resend business
  rules; the only module that reads/writes verification tokens.
- `backend/src/modules/auth/account.service.test.ts` — password policy helpers and link building
  that do not need a database (keep it small; behavior lives in the DB test).
- `backend/src/modules/dev/dev-outbox.routes.ts` — `GET /dev/outbox?to=`, development/test only.
- `backend/src/openapi/paths/dev.ts` — documents the outbox only in non-production.
- `backend/src/test/db/registration.db.test.ts` — the matrix below against real PostgreSQL.

### Modify

- `backend/src/modules/auth/auth.schemas.ts` — `registerSchema`, `verifyEmailSchema`,
  `resendVerificationSchema`; password policy.
- `backend/src/modules/auth/auth.controller.ts` — `register`, `verifyEmail`, `resendVerification`.
- `backend/src/modules/auth/auth.routes.ts` — three public routes with limiters.
- `backend/src/modules/auth/auth.service.ts` — the unverified login gate.
- `backend/src/modules/auth/auth.types.ts` — `PublicUser.emailVerifiedAt`.
- `backend/src/middleware/rate-limit.ts` — a reusable limiter factory plus the registration,
  resend and verification policies. Existing login behavior stays identical.
- `backend/src/middleware/rate-limit.test.ts` — keep the existing cases and add keying cases for the
  new policies.
- `backend/src/routes/index.ts` — mount the dev outbox only when `env.NODE_ENV !== 'production'`.
- `backend/src/openapi/registry.ts` — register the auth additions and conditionally the dev path.
- `backend/src/openapi/paths/auth.ts` — the three new operations and `emailVerifiedAt`.
- `backend/src/openapi/schemas.ts` — `publicUserSchema` gains `emailVerifiedAt`.
- `backend/src/openapi/openapi.test.ts` — expected operations in test and production envs.
- `backend/src/test/db/auth.db.test.ts` — fixture users are verified where the test signs in; add
  the unverified login cases or leave them to the new test file and delete nothing.
- `docs/specs/SPEC-009-account-lifecycle-and-invitations/PROGRESS.md` and this phase file.

### Do not touch

- `frontend/` and `e2e/`.
- `backend/src/modules/workspaces/`.
- The Phase 1 migration. No schema change is expected in this phase; if one becomes necessary, stop
  and treat it as a spec change.

## Requirements

### Registration

`POST /api/auth/register`

```json
{ "displayName": "Ada Lovelace", "email": "ada@example.com", "password": "..." }
```

- `displayName`: trimmed, 1–80 characters.
- `email`: trimmed, lowercased, RFC-valid, max 320.
- `password`: 12–200 characters, no composition rules.
- Response: always `202` with `{ "data": { "message": "Check your email..." } }`, identical for a
  new address, an existing verified address, a deactivated address and an existing unverified
  address.
- If the transport is unavailable: `503 EMAIL_UNAVAILABLE` before any user row is created.
- New address: create the user with `emailVerifiedAt: null`, issue a token, send the link.
- Existing verified or deactivated address: change nothing and send nothing.
- Existing unverified address: replace `passwordHash` and `displayName`, invalidate every unused
  token, issue a new token, send a new link. This lets the address owner correct a typo.
- Normalize before the lookup, so `Ada@Example.com` and `ada@example.com` are one account.
- The submitted password is always hashed, and an existing verified address spends an equivalent
  argon2 verification, so the response time does not trivially answer "does this account exist?".
  Residual differences (database writes) are acknowledged in the ADR; rate limits bound probing.

### Verification

`POST /api/auth/verify-email` with `{ "token": "..." }`.

- Hash the token, look it up, and compare `expiresAt` and `usedAt`.
- Valid: in one transaction set `usedAt` and, if `emailVerifiedAt` is null, set it to now.
- Already used and the user is verified: `200` with the same success message (a second click on a
  good link is not an error).
- Unknown, expired, or used while still unverified: one generic `400 INVALID_VERIFICATION_TOKEN`.
  The response never says which condition matched.
- Never set a session cookie. The controller must not call `createSession`.
- Rate-limited per address.

### Resend

`POST /api/auth/resend-verification` with `{ "email": "..." }`.

- Always `202` with the same body as registration.
- Only an existing, active, unverified account receives a new link. Invalidate unused tokens first.
- A verified or deactivated account and an unknown address get the same response and no message.
- `503` when the transport is unavailable, before the lookup if possible.
- Rate-limited per address and per address+email. Suggested: 10/hour per address, 3/hour per
  address+email.

### Login gate

- Keep the existing generic `401` for unknown account, wrong password and deactivated account.
- After a correct password and the deactivation check, an unverified account gets
  `403 EMAIL_NOT_VERIFIED` with a message that tells the person to check their email. No session is
  created and no cookie is set.
- Check the password first. Do not turn login into an unauthenticated "is this address registered?"
  oracle.

### Token and link

- 32 random bytes, base64url; store SHA-256 hex only.
- TTL from `EMAIL_VERIFICATION_TTL_HOURS`.
- Link: `${APP_ORIGIN}/verify-email#token=<token>`. The fragment is not sent in the HTTP request,
  so it does not appear in access logs or a `Referer` header.
- The email body is plain text and includes the link, the expiry and "if you did not request this,
  ignore this message". No token is logged.

### Development outbox

`GET /api/dev/outbox?to=ada@example.com` returns `{ "data": { "messages": [...] } }` with `to`,
`subject`, `text`, `createdAt`, newest last. `to` is optional and normalized.

- Mounted only when `NODE_ENV !== 'production'`; a production app returns `404` for the path.
- Documented in OpenAPI only when the environment is not production, and the production document
  test asserts it is absent.
- The README will warn that exposing a development server to a network also exposes the outbox.
- No authentication: it exists so a developer and Playwright can read a link without scraping logs.
  It exposes exactly what the log transport would have exposed in development.

### Rate limits

- Registration: 5/hour per address.
- Verification: 20/hour per address.
- Resend: 10/hour per address and 3/hour per address+email.
- Reuse `ipKeyGenerator`. Extend the existing factory rather than copy-pasting four limiter
  definitions. Keep the login limits at 20/5 and their current tests.

### OpenAPI

- New operations: `POST /auth/register`, `POST /auth/verify-email`,
  `POST /auth/resend-verification`, `GET /dev/outbox` (non-production only).
- Document `202`, `400`, `401` where applicable, `403 EMAIL_NOT_VERIFIED`, `429` and `503`.
- `publicUserSchema` and the frontend-facing user shape gain nullable `emailVerifiedAt`.
- Update `EXPECTED_OPERATIONS`; add a production-document assertion proving the dev path is absent.

## Acceptance criteria

- [ ] A new registration creates one unverified user and one token row; the database contains no raw
      token and the outbox contains one link with the token in the fragment.
- [ ] Registering the same verified address returns the same `202` body and does not change its
      password or send mail.
- [ ] Registering an unverified address rotates the password and invalidates older links.
- [ ] A valid link verifies the account exactly once, sets `usedAt`, and sets no cookie; a second use
      returns success without a second effect.
- [ ] Unknown, expired and used-while-unverified links share one generic `400`.
- [ ] Correct credentials for an unverified account return `403 EMAIL_NOT_VERIFIED` and no
      `Set-Cookie`; a wrong password still returns `401`.
- [ ] Resend follows the same generic `202` rule and invalidates the previous link for a live
      unverified account.
- [ ] The outbox route exists in development/test and returns `404` in production.
- [ ] Rate limits return `429` and do not depend on a spoofable `X-Forwarded-For`.
- [ ] OpenAPI operation coverage passes in both test and production environments.
- [ ] No new dependency.

## Validation

Run the orchestration validation list, then:

```text
npm run test:db -w backend
```

The DB test file must cover: new registration, verified duplicate, unverified re-registration,
valid verification, idempotent verification, unknown/expired/used token, unverified login gate,
resend for unverified/verified/unknown, outbox absence in production, and rate-limit `429`s. Record
the counts and any SKIP in `PROGRESS.md`.

## Notes for the implementer

- Reuse `spendPasswordVerificationTime` from `backend/src/lib/password.ts`; do not invent a second
  timing strategy.
- Keep HTTP concerns in the controller: status codes, bodies and headers. Put token and invitation
  rules in the service. The service must not know about Express.
- Use one transaction for "invalidate old tokens + create new token" and for "mark token used +
  verify user".
- `auth.db.test.ts` creates users directly; set `emailVerifiedAt` there or the existing login cases
  will correctly start failing.
- The outbox is per app instance. Tests build their app through `createApp`, so each test file gets
  its own outbox. Read it through the route, not by importing a singleton.
- Do not log the link at `info` in production; the transport is unavailable there.
