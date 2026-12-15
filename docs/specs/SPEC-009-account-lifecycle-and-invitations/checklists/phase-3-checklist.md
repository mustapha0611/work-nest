# Phase 3 checklist

## Files

- [ ] Only the files declared in the phase were created or modified.
- [ ] No backend, schema or E2E file was touched.
- [ ] The shared auth shell replaced the duplicated login layout without changing the rendered login
      screen.

## Behavior

- [ ] `/register` validates name, email, password 12–200 and confirmation matching before calling
      the API.
- [ ] A successful registration shows the check-email panel with the submitted address and a sign-in
      link; it does not sign in or navigate automatically.
- [ ] `503` and `429` have distinct, actionable messages and keep the form usable.
- [ ] `/verify-email` reads the token from the fragment, removes it from the address bar, calls the
      API once, and shows success, invalid, missing-token and loading states.
- [ ] Verification does not create a session and does not navigate away on its own.
- [ ] Sign-in with `EMAIL_NOT_VERIFIED` shows the verification message and a working resend action
      with the typed address, and does not navigate.
- [ ] The register link and the sign-in link are present and keyboard reachable.
- [ ] Loading, empty, error, success, disabled, hover and focus states are handled where relevant.

## Validation

- [ ] Every command in the orchestration skill's "Validation commands" list passes — evidence
      attached.
- [ ] New component and service specs pass and cover success, failure and loading.
- [ ] At least the register/verify/sign-in manual path was exercised, or it is recorded as `NOT RUN`
      for Phase 5.
- [ ] Every SKIP has a reason and was surfaced to the user.

## Iron rules

- [ ] No new dependency without approval.
- [ ] The token is never written to `localStorage`, `sessionStorage`, a query string or a log.
- [ ] No secrets, tokens or passwords committed.
- [ ] API calls stay in dedicated services, not page components.
- [ ] Tests cover success and failure paths; no test was weakened.
- [ ] Design tokens and existing UI primitives were reused; `docs/design-system.md` updated if a new
      pattern was introduced.
- [ ] No migration or schema change.

## Sign-off

- Implementer:
- Validator:
- Reviewer:
- User:
