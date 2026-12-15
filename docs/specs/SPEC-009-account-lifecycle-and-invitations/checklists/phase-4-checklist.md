# Phase 4 checklist

## Files

- [ ] Only the files declared in the phase were created or modified.
- [ ] No schema, migration, frontend or E2E file was touched.
- [ ] The workspace invitation mount appears before `/workspaces` and uses `mergeParams`.

## Behavior

- [ ] Create, resend, reset, list, revoke, accept and decline follow the documented status codes.
- [ ] `canGrantRole` runs before any email lookup on create.
- [ ] Self-invitation, already-member and deactivated-account cases are handled.
- [ ] A pending invitation resend rotates the same row; accepted/revoked/expired rows reset in place.
- [ ] `503 EMAIL_UNAVAILABLE` occurs before an invitation row is written.
- [ ] The invitation email contains the id link and no token; no link is logged.
- [ ] Admin list shows computed `PENDING`, `ACCEPTED`, `REVOKED`, `EXPIRED` consistently.
- [ ] `GET /invitations` returns only live invitations for the signed-in email.
- [ ] Acceptance requires the matching authenticated email and creates the invited role.
- [ ] A second accept is idempotent; concurrent accepts cannot create two memberships.
- [ ] A demoted or removed inviter causes `409` and the row is revoked atomically.
- [ ] Expired/revoked/already-accepted cases return the documented `410`.
- [ ] Decline and revoke are idempotent; a `MEMBER` gets `403` and a non-member `404` on admin routes.
- [ ] Every route is `401` without a session and documented in OpenAPI.
- [ ] The response never leaks another account's email outside the admin list.

## Validation

- [ ] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [ ] `npm run test:db -w backend` passes, including the invitation matrix.
- [ ] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [ ] No new dependency without approval.
- [ ] No token, session value, invitation link or password is logged or committed.
- [ ] Authorization is enforced server-side, including the inviter re-check at acceptance.
- [ ] Transactions cover membership + acceptance and inviter check + revoke.
- [ ] Tests cover success, invalid input, unauthenticated and unauthorized access; no test was
      weakened.
- [ ] API conventions, permissions or architecture updated if behavior changed.
- [ ] No migration or schema change.

## Sign-off

- Implementer:
- Validator:
- Reviewer:
- User:
