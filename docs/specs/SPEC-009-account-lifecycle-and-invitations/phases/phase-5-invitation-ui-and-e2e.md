# Phase 5: Invitation UI and browser journeys

**Status:** pending
**Depends on:** Phase 3, Phase 4

## Goal

After this phase an admin can invite and revoke people from the workspace screen, an invited person
can see and accept or decline the invitation either from the inbox or from the link in the email,
and a new person can follow that link through registration and verification back to the invitation.
Playwright proves both journeys end to end in Chromium against the real API and database.

## Files

### Create

- `frontend/src/app/core/invitations/invitation.models.ts` — `InvitationStatus`,
  `WorkspaceInvitation`, `MyInvitation`, request types.
- `frontend/src/app/core/invitations/invitation.service.ts` — all `/invitations` and workspace
  invitation HTTP calls.
- `frontend/src/app/core/invitations/invitation-errors.ts` — code-to-sentence mapping for invitation
  failures.
- `frontend/src/app/core/invitations/invitation.service.spec.ts` and `invitation-errors.spec.ts`.
- `frontend/src/app/features/invitations/invitation-section/` — the admin panel embedded in the
  workspace detail page: invite form, pending/current list, resend and revoke.
- `frontend/src/app/features/invitations/invitation-list-page/` — `/invitations`, the signed-in
  user's live invitations with accept/decline.
- `frontend/src/app/features/invitations/invitation-accept-page/` — `/invitations/:invitationId`,
  direct link page with details, accept/decline and expired/not-yours states.
- Spec files for the section and both pages.
- `e2e/account-lifecycle.spec.ts` — registration, verification, unverified login and resend.
- `e2e/invitations.spec.ts` — invite, register, verify, accept, membership visible; decline;
  wrong-account refusal.
- `e2e/support/outbox.ts` — reads `GET /api/dev/outbox?to=`, extracts the verification link and
  fails clearly when the message is missing.

### Modify

- `frontend/src/app/app.routes.ts` and `app.routes.spec.ts` — `/invitations`, `/invitations/:id`
  (auth guard) and return-path behavior.
- `frontend/src/app/core/auth/auth.guard.ts` and `auth.guard.spec.ts` — preserve the attempted URL
  as `returnUrl` when redirecting to login.
- `frontend/src/app/features/auth/login-page/login-page.ts` and `.spec.ts` — honor a safe
  `returnUrl`; carry it into the register link.
- `frontend/src/app/features/auth/register-page/register-page.ts` and `.html` — carry a safe
  `returnUrl` from query to the sign-in link.
- `frontend/src/app/features/workspaces/workspace-detail-page/workspace-detail-page.ts`, `.html`,
  `.spec.ts` — render `wn-invitation-section`; keep the existing add-existing-member form and label
  the two actions distinctly.
- `frontend/src/app/features/workspaces/workspace-list-page/workspace-list-page.ts`, `.html`,
  `.spec.ts` — link to `/invitations`.
- `e2e/support/fixtures.ts` — unique email helper, API helpers for invitations, maybe storage state
  for an invited account if useful.
- `frontend/src/app/core/workspaces/workspace.service.ts` only if the new panel needs a shared
  member shape; prefer importing the existing `WorkspaceMember` model.
- `docs/specs/SPEC-009-account-lifecycle-and-invitations/PROGRESS.md` and this phase file.

### Do not touch

- `backend/` except for a defect in the Phase 4 API, reported as a phase exception.
- `backend/prisma/`.
- Playwright configuration, worker count or retry settings. If a journey makes the sign-in or
  registration limiter flaky, fix the journey or record the blocker; do not weaken the limiter.

## Requirements

### Invitation service

Mirror the existing service style: private envelopes, typed models, one method per operation.

- `listMine()`, `accept(id)`, `decline(id)`
- `listForWorkspace(workspaceId)`, `invite(workspaceId, email, role)`, `revoke(workspaceId, id)`

The service returns models, not envelopes; components never see `{ data: ... }`.

### Admin panel in the workspace

- Visible only when the caller's workspace role is `ADMIN` or `OWNER`; this is convenience, the API
  still enforces it.
- Heading "Pending invitations" or "Invitations" with a short explanation that the person must sign
  in with the invited address.
- Invite form: email + role select limited to grantable roles, using the same `wn-text-field` and
  `wn-select-field` as the existing member form. Submit label "Send invitation". Disable while
  sending.
- Successful send: status message (`role="status"`), clear the form, refresh the list. A `200`
  (resent pending invitation) says the invitation was resent, not created twice.
- List states: loading, error with retry, empty ("No invitations yet."), rows with email, role,
  status badge, expiry/date, actions.
- Pending rows: "Resend" and "Revoke" (with an inline confirm, matching the member removal pattern).
- Accepted/revoked/expired rows: read-only status, no resend/revoke controls. Status badges reuse
  `wn-badge` tones: pending `info`, accepted `success`, revoked/expired `neutral` or `danger` per the
  design tokens.
- Errors use the code-based mapping: already member, self, role not grantable, email unavailable,
  rate limited, generic.
- Keep the existing "Add a member" form for existing accounts. Label it clearly (for example
  "Add an existing account") and hint that new people need an invitation, so the two forms are not
  confused.

### Invitation inbox (`/invitations`)

- Page heading "Invitations"; loading, error, empty and list states.
- Each row/card: workspace name, role, inviter name, expires date, Accept and Decline buttons.
- Accept: calls the API, shows the resulting workspace link and a success message, or removes the
  row and updates the list. Prefer linking to `/workspaces/:id` so the person can enter immediately.
- Decline: inline confirm, then removes the row.
- After accepting, the workspace list shows the new workspace on the next visit (the page can link
  to `/`).
- A `404`/`410` answer removes the stale invitation and explains that it is no longer available.
- A link to `/invitations` is available from the workspace list page.

### Direct link (`/invitations/:invitationId`)

- Protected by `authGuard`. An anonymous visitor is sent to `/login?returnUrl=...`; after signing in
  they return to the same invitation.
- Reads the signed-in user's live invitations, finds the id, and shows workspace, role, inviter and
  expiry with Accept/Decline.
- Not in the live list: distinguish the safe cases — not found/expired/already handled/not yours —
  without revealing another person's invitation. One honest message: "This invitation is no longer
  available for your account." with a link to the workspace list.
- Accept navigates to the workspace (or shows a clear "Joined" panel with a link) and decline shows
  a "Declined" state.
- A signed-in user with an unverified account cannot reach this page because sign-in is gated;
  explain this on the login page instead of inventing a bypass.

### Return path

- `authGuard` sends `{ returnUrl: state.url }` (path, query and fragment as produced by Angular) to
  `/login`.
- Only accept a `returnUrl` that starts with `/` and not `//`, and is not `/login` or `/register`.
  Rejecting anything else prevents an open redirect.
- Login navigates by URL to the validated return URL after success; without one it goes to `/`.
- The "Create an account" link carries the same validated returnUrl; the register success panel's
  "Sign in" link carries it back.

### Playwright journeys

Use unique addresses per run (`uniqueName`-style). Keep the number of real registrations in one run
small: the registration limiter is 5/hour per address, and the in-memory counters reset when the E2E
server starts.

1. **Register and verify.** Open `/register`, fill the form, submit, see the check-email panel. Read
   the link from the outbox with the API request context. Open the link; expect success, the token
   removed from the URL and no automatic session. Navigate to sign-in, sign in, and land on the
   workspace list with the empty state.
2. **Unverified sign-in and resend.** Register an account (through the API or UI), try to sign in
   with the right password. Expect the verification message, still on `/login`, no workspace
   heading; click resend and expect the status message.
3. **Invite a new person.** As the seeded owner (stored session), create a workspace, invite a
   unique address from the workspace detail panel, and see it listed as pending. In a fresh browser
   context, open the invitation link while signed out, get redirected to login, create an account
   with that address, verify through the outbox, sign in, return to the invitation, accept, and open
   the workspace. Verify the workspace appears for the new member and the member list for the owner
   contains the new account.
4. **Wrong account.** While signed in as another account, open someone else's invitation link and
   expect the "no longer available" state with no accept button and no membership.
5. **Decline.** Invite another address, accept the sign-in as that account (or use the inbox), decline
   from `/invitations`, and confirm the row disappears and the workspace is not added.

Playwright must not read tokens from the database or logs; the outbox route is the sanctioned
development channel. The `to` filter keeps parallel accounts from colliding, though the suite still
runs one worker.

### Tests

- Component/service unit tests cover loading, empty, error, success, disabled and pending states for
  the section and both pages, and the `returnUrl` validation cases (including `//evil.example`).
- The two E2E specs cover the five journeys above. Existing E2E suites must still pass without
  weakening.

## Acceptance criteria

- [ ] An admin can invite, resend and revoke from the workspace page; a plain member sees no panel
      and the API still refuses.
- [ ] The workspace page distinguishes adding an existing account from inviting a new address.
- [ ] `/invitations` lists only the signed-in user's live invitations and accepts or declines them.
- [ ] `/invitations/:id` works after login redirect, preserves the destination, and never offers
      accept for an invitation that does not belong to the signed-in email.
- [ ] `returnUrl` cannot leave the application origin; unsafe values fall back to `/`.
- [ ] Register and verify journey passes in Chromium with the token in the fragment only.
- [ ] Invite → register → verify → accept journey passes and both users see the membership.
- [ ] Declining and wrong-account journeys pass.
- [ ] All component unit tests cover loading, empty, error and success states.
- [ ] Keyboard: forms and the accept/decline/revoke actions are reachable, labelled and show focus.
- [ ] `npm run e2e` passes twice in a row; the second run is not blocked by the limiter.
- [ ] No new dependency and no change to the schema.

## Validation

Run the orchestration validation list, then:

```text
npm run test:db -w backend
npm run e2e
npm run e2e
```

Two consecutive E2E runs prove the suite does not depend on leftover rows from the first and does
not trip the limiter within one server lifetime. Record pass counts, durations and any SKIP in
`PROGRESS.md`. If a browser check cannot be run, record it as `NOT RUN` with the reason; do not mark
it passed.

## Notes for the implementer

- The existing member panel's inline-confirm pattern and `pendingUserId` signal are the model for
  invitation actions; do not use `window.confirm`.
- The workspace detail page is already large. Keep the invitation panel in its own component with
  inputs (`workspaceId`, `callerRole`) rather than growing the page component.
- The workspace detail page loads workspace, members and now invitations. Render the invitation
  section after the members section and let it manage its own loading/error state.
- The API's 403 response on email mismatch is not a normal user-facing path for the direct link
  because the page only loads the signed-in user's own list; still map it in `invitation-errors.ts`.
- Playwright `request` shares cookies with the browser context when created from `page.request`, but
  not with a separate `request` fixture configured for another context. Use the explicit base URL
  and check which context owns the cookie for outbox/API calls.
- The outbox route is `http://localhost:3100/api/dev/outbox`; the frontend proxy also exposes it at
  `/api/dev/outbox` on port 4300, so the page's `request` can use the relative path.
- Keep `fullyParallel: false`, one worker and `retries: 0`.
