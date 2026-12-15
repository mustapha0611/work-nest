# Phase 2 checklist

## Files

- [ ] Only the files declared in the phase were created or modified.
- [ ] No schema or migration change was made.
- [ ] No frontend or E2E file was touched.
- [ ] The dev outbox route is mounted from `routes/index.ts` only outside production.

## Behavior

- [ ] Registration returns the same `202` body for new, verified, deactivated and unverified
      addresses.
- [ ] New accounts are `emailVerifiedAt: null` and receive exactly one hashed token row.
- [ ] Verified duplicates and deactivated accounts are not modified and receive no mail.
- [ ] Unverified re-registration replaces the password/display name and invalidates old tokens.
- [ ] A valid verification link verifies once, sets `usedAt`, sets no cookie and returns success on a
      second use.
- [ ] Unknown, expired and used-while-unverified links share one generic `400`.
- [ ] Correct credentials for an unverified account return `403 EMAIL_NOT_VERIFIED` with no cookie;
      wrong credentials still return `401`.
- [ ] Resend follows the generic `202` rule and rotates the live token.
- [ ] `503 EMAIL_UNAVAILABLE` happens before a user row is created.
- [ ] The outbox exists in development/test (`200`) and is absent in production (`404`).
- [ ] Rate limits return `429`, use `ipKeyGenerator` and cannot be bypassed with `X-Forwarded-For`.
- [ ] OpenAPI covers the new operations and `emailVerifiedAt`, and the production document omits the
      dev route.

## Validation

- [ ] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [ ] `npm run test:db -w backend` passes, including the new registration matrix.
- [ ] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [ ] No new dependency without approval.
- [ ] No token, link or password is logged or committed.
- [ ] Verification never creates a session.
- [ ] Authorization and account-state checks are server-side.
- [ ] Tests cover success, invalid input, unauthenticated access and boundary cases; no test was
      weakened.
- [ ] API conventions or architecture updated if the response shape changed.
- [ ] Migrations unchanged.

## Sign-off

- Implementer:
- Validator:
- Reviewer:
- User:
