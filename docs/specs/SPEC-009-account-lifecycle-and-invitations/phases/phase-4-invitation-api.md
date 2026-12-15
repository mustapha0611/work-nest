# Phase 4: Invitation API

**Status:** pending
**Depends on:** Phase 1, Phase 2

## Goal

After this phase an `ADMIN` or `OWNER` can invite an email address to a workspace, resend or revoke
that invitation, and the invited person — signed in with the matching email — can see, accept or
decline it. A person who is not yet a member receives a link that sends them through registration
and verification and then to the invitation. Every rule is enforced by the API; the UI comes in
Phase 5.

## Files

### Create

- `backend/src/modules/invitations/invitations.schemas.ts` — body and parameter schemas.
- `backend/src/modules/invitations/invitations.types.ts` — API shapes and status computation.
- `backend/src/modules/invitations/invitations.service.ts` — all business rules and transactions.
- `backend/src/modules/invitations/invitations.controller.ts` — HTTP concerns only.
- `backend/src/modules/invitations/invitations.routes.ts` — two routers: workspace-scoped admin
  routes and the signed-in user's own invitations.
- `backend/src/modules/invitations/invitations.service.test.ts` — pure status/expiry helpers.
- `backend/src/test/db/invitations.db.test.ts` — the matrix below against real PostgreSQL.
- `backend/src/openapi/paths/invitations.ts` — the new operations.

### Modify

- `backend/src/routes/index.ts` — mount `/workspaces/:workspaceId/invitations` before
  `/workspaces`, and `/invitations`.
- `backend/src/openapi/registry.ts` — register the invitation paths.
- `backend/src/openapi/schemas.ts` — invitation and invitation-list schemas.
- `backend/src/openapi/openapi.test.ts` — expected operations and security assertions.
- `backend/src/lib/email/index.ts` — only if the invitation link composition needs a shared helper;
  prefer building the link in the invitation service.
- `docs/specs/SPEC-009-account-lifecycle-and-invitations/PROGRESS.md` and this phase file.

### Do not touch

- `backend/prisma/schema.prisma` and applied migrations. Phase 1 defined the model; this phase uses
  it.
- `backend/src/modules/auth/` except for a compatibility fix that is reported.
- `frontend/` and `e2e/`.
- `backend/src/modules/workspaces/` except for importing `canGrantRole` and reading
  `req.membership`; do not duplicate the role rules.

## Requirements

### Endpoints

Workspace-scoped, all require `ADMIN` through `createRequireWorkspaceRole('ADMIN')`:

| Method | Path                                                          | Result                                       |
| ------ | ------------------------------------------------------------- | -------------------------------------------- |
| GET    | `/workspaces/{workspaceId}/invitations`                       | current invitation rows with computed status |
| POST   | `/workspaces/{workspaceId}/invitations`                       | `201` new/reset, `200` resent pending        |
| POST   | `/workspaces/{workspaceId}/invitations/{invitationId}/revoke` | `204`, idempotent                            |

Signed-in user:

| Method | Path                                  | Result                                 |
| ------ | ------------------------------------- | -------------------------------------- |
| GET    | `/invitations`                        | live invitations addressed to my email |
| POST   | `/invitations/{invitationId}/accept`  | `200` membership, idempotent           |
| POST   | `/invitations/{invitationId}/decline` | `204`, idempotent                      |

Mount the workspace router with `Router({ mergeParams: true })` or the nested `workspaceId` will be
undefined. Register the longer `/workspaces/:workspaceId/invitations` mount before `/workspaces`.

### Create or resend

Body: `{ "email": string, "role": "MEMBER" | "ADMIN" | "OWNER" }`, default `MEMBER`.

Order of checks matters:

1. Validate the body and the path id.
2. `canGrantRole(actorRole, role)` → `403 FORBIDDEN`. This runs before any email lookup, matching
   `addWorkspaceMember`, so a forbidden request cannot probe addresses.
3. The email is not the actor's own → `400 SELF_INVITATION`.
4. If an active account already has a membership in this workspace → `409 ALREADY_MEMBER`.
5. If an account exists and is deactivated → `409 ACCOUNT_INACTIVE`.
6. If the email transport is unavailable → `503 EMAIL_UNAVAILABLE`. Do this before writing the row,
   so no invitation exists that nobody can receive.
7. Upsert the one `(workspaceId, email)` row:
   - new row → `expiresAt = now + INVITATION_TTL_DAYS`, `invitedById = actor`, `201`;
   - pending row → update role and inviter, extend expiry, `200` (the same row, one live link);
   - accepted, revoked or expired row → clear `acceptedAt`, `acceptedById`, `revokedAt`, update
     role/inviter/expiry, `201` (a fresh invitation, still one row).
8. Send the message after the transaction commits. A send failure is logged without the link and
   does not roll back a row the person can still receive after a resend. (The outbox cannot fail;
   this is written for the future provider.)

Email: subject "You have been invited to {workspace}"; plain text with inviter name, role, workspace
name, expiry, link `${APP_ORIGIN}/invitations/${id}`, and "sign in or create an account with this
email address". The link carries an id, not a token; the email address is the proof of ownership.

### List for admins

- Return the workspace's current rows, newest first, including computed status:
  `PENDING`, `ACCEPTED`, `REVOKED`, `EXPIRED`.
- A row is `EXPIRED` when `expiresAt <= now` and it is neither accepted nor revoked.
- Include `id`, masked? No: admins invited these addresses and already know them, so show the email.
- Include role, inviter display name, `createdAt`, `expiresAt`, `acceptedAt`, `revokedAt`.
- A `MEMBER` gets `403`; a non-member gets `404` from the gate.

### List for the invited person

- `GET /invitations` returns only rows whose normalized email equals `req.user.email`.
- Only live invitations: not accepted, not revoked, not expired.
- Include workspace `{ id, name, slug }`, role, inviter display name, `expiresAt`, `createdAt`.
- Sorted by expiry ascending, so the most urgent is first.
- This does not return the id of anyone else's invitation, and does not reveal other addresses.

### Accept

1. Require a session. The invitation id is validated as a UUID.
2. Load the invitation. Unknown id → `404 INVITATION_NOT_FOUND`.
3. Normalize `req.user.email` and the invitation email. Mismatch →
   `403 INVITATION_EMAIL_MISMATCH` ("This invitation was sent to a different email address.").
4. Accepted by this same user, and that user is already a member → `200` idempotent with the current
   membership. Accepted by someone else, revoked, or expired → `410 INVITATION_NO_LONGER_VALID`.
5. Re-check the inviter: load `invitedById`'s membership in the workspace. If it is gone, or
   `canGrantRole(inviterRole, invitation.role)` is false, atomically set `revokedAt = now` and return
   `409 INVITER_NOT_ALLOWED`. A demoted inviter must not be able to grant a role through an old row.
6. In one transaction:
   - if a membership already exists (for example the person was added directly after the invite),
     do not change its role; mark the invitation accepted and return the existing membership;
   - otherwise create the membership with `invitation.role`, set `acceptedAt` and `acceptedById`,
     and return it.
7. Translate a `(workspaceId, userId)` unique violation to the same idempotent result rather than a
   `500`; two accepts can race.
8. The response uses the same member shape as the existing members endpoints, so the UI can reuse
   the model.

### Decline

- Require a session, the same email match, and a live invitation.
- Set `revokedAt = now`. `204`; declining twice is also `204`.
- An accepted invitation cannot be declined (`410`).
- The inviter is not re-checked: declining is always safe.

### Revoke

- `ADMIN` gate, then the invitation must belong to the path workspace, else `404`.
- Already revoked → `204`. Accepted → `409 INVITATION_ALREADY_ACCEPTED`.
- No email is sent. Revocation is silent by design; the invited person finds out on acceptance.

### Expiry and cleanup

- Expiry is checked on read and accept; no cron job is added.
- Rows stay until the `(workspaceId, email)` slot is reused. A cleanup job is a Next/Later concern.

### Security

- No route trusts a client-supplied workspace id for authorization; the gate resolves membership.
- The invitation role is checked against `canGrantRole` at creation **and** against the inviter's
  current role at acceptance.
- A forwarded invitation cannot be accepted by another account.
- No token, session value or invitation link is logged.
- The response never includes another user's email through the accept/decline paths.

### OpenAPI

Add the six operations, their bodies, statuses (`200`, `201`, `204`, `400`, `401`, `403`, `404`,
`409`, `410`, `429`, `503` where applicable) and security requirements. Extend
`EXPECTED_OPERATIONS` and the cookie-protection test.

## Acceptance criteria

- [ ] `POST` creates one invitation row, sends one outbox message containing the invitation id, and
      returns `201`.
- [ ] Re-inviting a pending address rotates the same row, extends expiry and returns `200`.
- [ ] Re-inviting an accepted/revoked/expired address resets that row and returns `201`.
- [ ] `ADMIN` cannot invite `OWNER`; `MEMBER` cannot reach the route; a non-member gets `404`.
- [ ] Self-invitation, already-member and deactivated-account cases return the documented `4xx`.
- [ ] The outbox contains no verification token and the invitation link contains no secret.
- [ ] `GET /invitations` returns only live invitations for the signed-in email.
- [ ] Accepting with a different email returns `403` and creates no membership.
- [ ] Accepting a live invitation creates a membership with the invited role.
- [ ] A second accept is idempotent; two concurrent accepts do not create two memberships.
- [ ] A demoted or removed inviter makes acceptance fail with `409` and revokes the row.
- [ ] Expired, revoked and already-accepted rows return `410` where specified.
- [ ] Decline and revoke are idempotent `204`s.
- [ ] `503 EMAIL_UNAVAILABLE` happens before an invitation row is written.
- [ ] Every route is `401` without a session and documented in OpenAPI.
- [ ] No new dependency.

## Validation

Run the orchestration validation list, then:

```text
npm run test:db -w backend
```

The DB test file covers: create as owner/admin/member/outsider, grant rules, self/already-member/
deactivated, resend rotation, reset after accepted/revoked/expired, email content, admin list statuses,
my-invitations filtering, accept success/email mismatch/expiry/revocation/idempotency/race, inviter
demoted/removed, decline, revoke, transport unavailable, and unauthenticated access. Record counts
and any SKIP in `PROGRESS.md`.

## Notes for the implementer

- Reuse `canGrantRole` from `backend/src/modules/workspaces/roles.ts`; do not copy the rank table.
- Read `addWorkspaceMember` for the existing error codes and check order, and keep the two flows
  consistent where they overlap.
- Use Prisma transactions for the inviter check + revoke and for membership + acceptance.
- `HttpError` is the only way to signal an expected failure; the central handler owns the shape.
- Status is computed, not stored: `acceptedAt` first, then `revokedAt`, then expiry, else `PENDING`.
- Do not add an invitation token. The id is a locator; the authenticated email is the credential
  proof. The ADR records this choice.
- Keep the admin list free of sessions, tokens and password data; select only the fields the UI
  needs.
- Invitation expiration uses the same `now` value for every row in one list response, so the list
  cannot disagree with itself mid-iteration.
