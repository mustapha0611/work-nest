# Phase 5 checklist

## Files

- [ ] Only the files declared in the phase were created or modified.
- [ ] No backend, schema or migration file was touched.
- [ ] Playwright config, worker count and retries are unchanged.

## Behavior

- [ ] The workspace page separates adding an existing account from inviting a new address.
- [ ] Only `ADMIN`/`OWNER` sees the invitation panel; the API still refuses a plain member.
- [ ] Invite, resend and revoke work from the panel with loading, empty, error and success states.
- [ ] `/invitations` lists only the signed-in user's live invitations and supports accept/decline.
- [ ] `/invitations/:id` survives the login redirect, shows the right invitation and refuses an
      invitation that does not belong to the account.
- [ ] `returnUrl` is validated and cannot navigate to another origin or back to login/register.
- [ ] Register and verify journey passes: outbox link, fragment token, success, no auto-session.
- [ ] Invite → register → verify → accept journey passes and both users see the membership.
- [ ] Unverified sign-in and resend journey passes.
- [ ] Wrong-account and decline journeys pass.
- [ ] Keyboard reachability, labels, focus visibility and `role="status"`/`role="alert"` are checked.
- [ ] The suite does not exceed the registration or sign-in limiter within one server lifetime.

## Validation

- [ ] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [ ] `npm run e2e` passes twice in a row; counts and durations recorded.
- [ ] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [ ] No new dependency without approval.
- [ ] No token, password or invitation link is written to storage or logs by the application.
- [ ] Authorization is enforced server-side; the hidden panel is convenience only.
- [ ] Tests cover success, failure and authorization paths; no test was weakened.
- [ ] Design tokens and existing primitives are reused; `docs/design-system.md` updated if a new
      pattern was introduced.
- [ ] No schema or migration change.
- [ ] E2E data is unique per run and the second run does not depend on the first.

## Sign-off

- Implementer:
- Validator:
- Reviewer:
- User:
