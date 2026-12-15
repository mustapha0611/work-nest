# Phase 3: Registration and verification UI

**Status:** pending
**Depends on:** Phase 2

## Goal

After this phase a person can create an account and verify an email address in the browser, without
touching the API by hand. The sign-in screen explains an unverified account and offers to resend the
message. The invitation screens are not built yet; the API from Phase 2 is the only thing this phase
consumes.

## Files

### Create

- `frontend/src/app/features/auth/auth-shell/` — one presentational shell for the brand panel and
  the card (`auth-shell.ts`, `.html`, `.css`, `.spec.ts`). Login, register and verify use it so the
  three screens cannot drift apart.
- `frontend/src/app/features/auth/register-page/` — `register-page.ts`, `.html`, `.css`, `spec.ts`.
- `frontend/src/app/features/auth/verify-email-page/` — same four files.
- `frontend/src/app/features/auth/register-page/register-page.spec.ts` — validation, success,
  API failure, unavailable transport.
- `frontend/src/app/features/auth/verify-email-page/verify-email-page.spec.ts` — missing, valid,
  invalid and already-used token; fragment removal.

### Modify

- `frontend/src/app/core/auth/auth.service.ts` — `register`, `verifyEmail`, `resendVerification`,
  and `emailVerifiedAt` on `AuthUser`.
- `frontend/src/app/core/auth/auth.service.spec.ts` — the three calls, bodies and envelopes.
- `frontend/src/app/core/auth/auth-errors.ts` — map `EMAIL_NOT_VERIFIED`, `EMAIL_UNAVAILABLE`,
  `INVALID_VERIFICATION_TOKEN` and `RATE_LIMITED` to actionable text; add a predicate the login page
  can use to show the resend action.
- `frontend/src/app/core/auth/auth-errors.spec.ts` — one case per code.
- `frontend/src/app/features/auth/login-page/login-page.ts` and `.html` — verified-state handling,
  resend action, register link, shared shell.
- `frontend/src/app/features/auth/login-page/login-page.spec.ts` — unverified response shows the
  resend control and does not navigate.
- `frontend/src/app/app.routes.ts` and `app.routes.spec.ts` — `/register` (guest guard) and
  `/verify-email` (public) routes.
- `docs/design-system.md` only if the shared shell introduces a reusable pattern worth documenting.
- `docs/specs/SPEC-009-account-lifecycle-and-invitations/PROGRESS.md` and this phase file.

### Do not touch

- `backend/` except for a bug found while consuming the Phase 2 contract; such a change is reported
  as a phase exception.
- `frontend/src/app/features/workspaces/`.
- `e2e/`.
- `login-page.css` beyond moving shared layout into `auth-shell`.

## Requirements

### Auth service

- `register({ displayName, email, password })` → `POST /api/auth/register`, returns the message.
- `verifyEmail(token)` → `POST /api/auth/verify-email`, returns the message.
- `resendVerification(email)` → `POST /api/auth/resend-verification`, returns the message.
- None of these changes `AuthService`'s session state. Registration and verification do not sign the
  person in.
- Keep envelopes private, as the existing service does.

### Register page (`/register`)

- Fields: display name, email, password, confirm password.
- Client validation: required fields, valid email, password 12–200, confirmation matches. Show the
  requirement before submission, not only after a failure.
- `autocomplete`: `name`, `email`, `new-password` on both password fields.
- Submit disables the button and shows "Creating account…".
- Success replaces the form with a confirmation panel: "Check your email for a verification link",
  the address, and a link to sign in. Do not navigate automatically; the person may want to read the
  address they typed.
- `503 EMAIL_UNAVAILABLE` explains that account creation is temporarily unavailable and keeps the
  form usable.
- `429` explains the wait. A generic failure never clears the form.
- The page is wrapped in `guestGuard`; a signed-in user is sent to the workspace list.

### Verify page (`/verify-email`)

- Read the token from the URL fragment (`#token=...`) with `ActivatedRoute.fragment`.
- Remove the fragment from the address bar immediately after reading it, using Angular's `Location`
  (`replaceState`), so the token does not linger in history or a screen share.
- Call the API once. Guard against Angular's development-mode double invocation (for example with a
  `started` signal or `take(1)`), so a single link produces one request.
- States:
  - missing token: explain that the link is incomplete, with links to sign in and resend;
  - checking: a labelled progress state;
  - success: "Email verified", link to sign in (do not sign in automatically);
  - invalid, expired or used: one message, a link to sign in and a resend form/action.
- A signed-in visitor is not redirected away; verifying a second address is legitimate. The route
  has no guard.
- Title: `Verify email · WorkNest`.

### Login page

- On `403 EMAIL_NOT_VERIFIED`, show: "Verify your email before signing in." plus a "Resend
  verification email" button that uses the email already typed in the form.
- Resend success is announced politely (`role="status"` or `aria-live="polite"`) and does not
  navigate.
- Keep the existing generic handling for `401`; do not reveal whether the account exists.
- Footer link: "New to WorkNest? Create an account."
- The password field keeps `autocomplete="current-password"`; the login form does not clear on a
  verification error.

### Shell and design system

- Move the existing brand panel and card markup/styles from `login-page` into `auth-shell` with a
  content slot. The rendered login screen must look the same.
- Use `wn-text-field`, `wn-button` and the existing tokens. Do not introduce arbitrary colors,
  spacing or a new UI library.
- Every error is a `role="alert"`; success/status messages use `role="status"`.
- Focus moves to the error or success heading after submission where it helps a keyboard user.

### Tests

- HTTP tests assert method, URL, body and returned message; no real network.
- Register page: invalid form blocks the call; success shows the confirmation; API failure shows an
  alert and keeps the form; 503 has its own message.
- Verify page: missing token skips the call; valid token shows success; invalid token shows the
  generic message; the fragment is removed; one call per visit.
- Login page: `EMAIL_NOT_VERIFIED` shows the resend control, a resend calls the service with the
  typed address, and a successful login still navigates as before.

## Acceptance criteria

- [ ] `/register` creates an account and shows the check-email panel.
- [ ] The confirmation panel names the address that was submitted and links to sign in.
- [ ] `/verify-email#token=...` calls the API once, strips the fragment and shows success or a
      generic failure.
- [ ] A missing token never calls the API and offers a resend path.
- [ ] Signing in with an unverified account shows the verification message and a working resend
      action, without navigating.
- [ ] The login screen's appearance is unchanged apart from the new copy and links.
- [ ] All new controls have labels, keyboard reachability and visible focus.
- [ ] No `any`, no new dependency, no direct HTTP call outside `AuthService`.
- [ ] Frontend tests cover success, failure and loading for both new pages.

## Validation

Run the orchestration validation list. For the UI itself, run the app and check:

```text
npm run dev -w backend
npm run start -w frontend
```

Manual checks (also recorded in the M13 QA guide in Phase 6): register with a unique address, read
the link in `/api/dev/outbox`, open it, verify, sign in, and repeat with an expired/used link. Record
what was actually run in `PROGRESS.md`; unrun browser checks stay `NOT RUN` until Phase 5's E2E run.

## Notes for the implementer

- Read the existing `login-page` component and its spec first; extend its patterns rather than
  inventing a second form style.
- `wn-text-field` owns label, error and hint rendering. Do not put a second `<label>` around it.
- Keep the token out of `localStorage`, `sessionStorage`, query strings and analytics.
- `HttpClient` errors are `HttpErrorResponse`; reuse `apiErrorCode` rather than parsing bodies again.
- The backend returns `202` for registration and resend. Do not treat `202` as an error; Angular's
  `HttpClient` resolves it normally.
- Success is not a session. If the person reloads after verifying, `GET /auth/me` still returns
  `401` until they sign in.
