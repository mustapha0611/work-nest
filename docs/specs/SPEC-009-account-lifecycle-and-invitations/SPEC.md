# SPEC-009: Account lifecycle and invitations

**Status:** Approved; Phase 1 in progress
**Created:** 2026-12-14
**Owner:** orchestrator

## Problem

WorkNest has no way for a person to obtain an account. The only accounts that exist are the two
rows written by `prisma/seed.ts`, and every other account must be inserted directly into PostgreSQL.
Adding a member to a workspace therefore requires the account to exist first, which makes the
membership screen useful only for people who are already inside.

This blocks the product in three ways:

1. **No onboarding.** A real team cannot start using WorkNest without a developer running SQL.
2. **No proof of email ownership.** Membership is granted by email, but nothing proves that the
   person who controls an account controls its address. Password reset, notifications and secure
   invitations all depend on that proof.
3. **No invitation for new people.** An `ADMIN` can only add an existing account. The natural flow
   — "invite alice@example.com, she registers and joins" — does not exist.

The milestone also has to be honest about email. WorkNest has no email provider, and adding one
requires an account, credentials, a deliverability story and a new dependency. The milestone must
therefore build the account lifecycle behind a transport boundary, so a real provider can be added
later without rewriting registration or invitation logic.

## Scope

### In scope

- Registration with display name, email and password.
- Email verification through a one-time link, with resend, expiry and single use.
- A login gate: an account whose email is not verified cannot sign in.
- A development email outbox that captures messages in memory and exposes them through a
  development/test-only route. No network email, no provider, no new dependency.
- Workspace invitations by email for people who are not yet members, with role, expiry, revoke,
  resend, accept and decline.
- Acceptance rules: the signed-in account's email must match the invitation, the invitation must be
  live, and the inviter must still be allowed to grant the role at acceptance time.
- Frontend screens: register, verify email, invitation inbox, invitation accept/decline, and an
  invite panel on the workspace detail page.
- Playwright journeys for registration → verification → sign-in and invite → accept.
- ADR, architecture, API conventions, testing notes, learning note and an M13 QA guide.

### Out of scope

- A real email provider (SMTP, API vendor, queue, templates with branding, bounce handling). The
  transport interface is the seam; the provider is a separate milestone with its own approval.
- Password reset, password change, email change, account deletion and re-verification of a changed
  address.
- Self-service workspace creation by invited users, domain allowlists, bulk invitations, invitation
  links that create an account without registration, and invitation expiry reminders.
- Audit-log storage for registration, verification or invitation events. Existing request logging
  stays as it is.
- SSO, OAuth, magic-link sign-in, multi-factor authentication and "remember this device".
- New runtime dependencies. `argon2`, `zod`, Prisma and Express already cover this milestone.
- A distributed rate-limit store. The in-memory limiter limitation recorded in ADR 0007 still
  applies and is repeated in the new ADR.

## Iron rules

1. **No email provider and no new dependency.** Email goes through an `EmailTransport` interface.
   Outside production the only implementation is the in-memory outbox; in production the transport
   is `none` and every endpoint that would send mail answers `503 EMAIL_UNAVAILABLE`. Production
   never logs a token or a link.
2. **Raw verification tokens are never stored or logged.** The database stores only a SHA-256 hash.
   The link carries the token in a URL fragment, so it is not sent to a server, proxy or referrer.
3. **Registration and resend are non-enumerable.** A well-formed request always answers `202` with
   the same body and shape, whether the address is new, already verified, deactivated or belongs to
   an existing unverified account. Malformed input is a `400` before any account lookup, so it
   reveals nothing about accounts. The work done per request is kept comparable (see the timing note
   in Phase 2).
4. **Verification never creates a session.** A verified account signs in through `POST /auth/login`
   like every other account. The verification response sets no cookie.
5. **An unverified account cannot authenticate.** The login handler verifies the password first and
   only then reveals `403 EMAIL_NOT_VERIFIED`. An incorrect password still returns the generic
   `401`, so the endpoint does not reveal account state to someone who does not know the password.
6. **An invitation is bound to an email, not to a link.** The invitation URL carries a row id, which
   is an identifier, not a credential. Acceptance requires a signed-in account whose normalized
   email equals the invitation email. Forwarding the email to another person grants them nothing.
7. **Inviter authority is re-checked at acceptance.** The inviter's current membership and
   `canGrantRole` result decide whether the invitation can still be honoured. A demoted or removed
   inviter cannot grant a role through an old invitation.
8. **Acceptance is transactional and idempotent.** Membership creation and invitation state change
   commit together. A second accept for an existing member returns success without a duplicate
   membership or a second role change.
9. **The development outbox route never exists in production.** It is mounted only when
   `NODE_ENV !== 'production'`, and a production-env test asserts the route is absent.
10. **Migrations are additive; no applied migration is edited.** Existing rows are handled by an
    explicit backfill decision, not by rewriting history.
11. **Server-side authorization is the only authorization.** Hiding the invite panel from non-admins
    is a usability choice; every invitation route enforces `ADMIN`/`canGrantRole` on the server.
12. **No test was weakened to pass.** New behavior gets success, invalid-input, unauthenticated and
    unauthorized cases.

## Phases

| Phase | Goal                                                                    | Files                                                                                                   | Status   |
| ----- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------- |
| 1     | Schema, migration, generic token helper, email transport and outbox     | `backend/prisma/schema.prisma`, migration, `backend/src/lib/{opaque-token,email}`, env, seed, tests     | approved |
| 2     | Registration, verification, resend, login gate and dev outbox API       | `backend/src/modules/auth`, `backend/src/modules/dev`, rate limiter, OpenAPI, DB tests                  | pending  |
| 3     | Registration and verification screens, login verification state         | `frontend/src/app/features/auth/*`, `core/auth/*`, `app.routes.ts`, unit tests                          | pending  |
| 4     | Invitation API: list, create, revoke, accept, decline, inviter re-check | `backend/src/modules/invitations`, `routes/index.ts`, OpenAPI, DB tests                                 | pending  |
| 5     | Invitation UI, onboarding return path and browser journeys              | `frontend/src/app/features/{invitations,workspaces}`, `core/workspaces`, guards, `e2e/*`                | pending  |
| 6     | ADR, docs, learning note, QA guide and final validation                 | `docs/decisions/0013-*`, `docs/learning/15-*`, `docs/qa/M13-*`, architecture/API/testing/README/roadmap | pending  |

## Validation

Every command in the orchestration skill's "Validation commands" list, in that order. Add:

```text
npm run test:db -w backend
npm run e2e
```

Spec-specific manual checks, recorded in the M13 QA guide:

- Register with a new address, read the link from `/api/dev/outbox`, verify, sign in.
- Register an address that already exists; both attempts return the same `202` body.
- Sign in with the correct password before verification; expect `403 EMAIL_NOT_VERIFIED` and no
  session cookie.
- Reuse a verification link; expect the documented idempotent/expired result and no second session.
- Invite an address with no account, register it, accept the invitation, and confirm membership.
- Try to accept another person's invitation while signed in; expect `403` and no membership.
- Demote the inviter, then accept; expect the invitation to be refused.
- Start the API with `NODE_ENV=production` and `EMAIL_TRANSPORT=none`; confirm registration and
  invitation creation return `503` and `/api/dev/outbox` is `404`.

## Decisions and open questions

1. **Email transport is a seam, not a provider.** `EMAIL_TRANSPORT` defaults to `outbox` outside
   production and to `none` in production; explicitly setting `outbox` in production is rejected.
   Registration and invitation creation answer `503 EMAIL_UNAVAILABLE` when mail cannot be sent,
   rather than creating accounts nobody can verify. A provider is the next milestone after
   approval. **Approved.**
2. **Password policy: minimum 12 characters, maximum 200, no composition rules.** Length beats
   forced symbols; the upper bound protects the hashing cost. `loginSchema` keeps its current
   permissive check so existing passwords remain valid. **Needs approval.**
3. **Verification token: 24 hours, single use, SHA-256 at rest.** A consumed token for an already
   verified user returns `200` idempotently; an expired or unknown token returns one generic `400`.
   **Needs approval.**
4. **Invitation lifetime: 7 days, one current row per `(workspaceId, email)`.** Re-inviting after
   acceptance, revocation or expiry rotates the same row rather than growing an audit table. The
   row records `acceptedAt`/`acceptedById` and `revokedAt`; history beyond that is out of scope.
   **Needs approval.**
5. **Invitation links carry an id, not a token.** Acceptance is bound to the authenticated email, so
   the link is a locator. The email address is the credential's owner proof; the link is not.
   **Needs approval.**
6. **Unverified re-registration replaces the pending account's password and display name.** The
   person who receives the verification mail controls the address, so letting them correct a typo
   is safe. Verified accounts are never modified by registration. **Needs approval.**
7. **Existing accounts are backfilled as verified.** The migration sets `emailVerifiedAt = now()`
   for rows that predate the column, because those accounts have no token and locking them out
   would be a regression. The seed marks both demo accounts verified. **Needs approval.**
8. **The development outbox is unauthenticated but development-only.** It is reachable only when the
   API runs with `NODE_ENV=development` or `test`, and it is the only way E2E can read a link. If a
   developer exposes the dev server to a network, the outbox is exposed too; the README says so.
   **Needs approval.**
9. **Public users gain `emailVerifiedAt`.** `GET /auth/me` and login return `emailVerifiedAt`, so the
   UI can distinguish a verified account from a pending one without a second endpoint. No hash,
   token or invitation secret is added to the user shape. **Needs approval.**
