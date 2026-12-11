# QA: M10 OpenAPI documentation and hardening reviews

**Milestone:** M10
**Status:** passed with gaps (API checks run; browser and assistive-technology cases NOT RUN)
**Related spec:** `docs/specs/SPEC-006-openapi-and-reviews/`
**Related reviews:** [security](../reviews/security-M10.md) · [accessibility](../reviews/accessibility-M10.md)
**Last updated:** 2026-12-11

## Scope

This guide covers:

- the generated OpenAPI document at `GET /api/openapi.json`;
- the development Swagger UI at `/api/docs` and its production gate;
- the security fixes that are observable from HTTP: `Cache-Control`, the 413 and 400 mappings,
  production configuration refusal, and the absence of secrets in the contract;
- the accessibility fixes that are observable in markup: route titles, `role="status"` regions and the
  live task count.

Deliberately left to automated tests or a later pass:

- full endpoint behaviour (auth, workspaces, projects, tasks) — covered by the M5–M9 guides and the DB
  suite;
- the production image, proxy, `TRUST_PROXY`, shared rate-limit store and session pruning — M11;
- screen-reader, zoom, reflow and automated axe runs — `NOT RUN` below.

## Prerequisites

- Node `24.15.0` and npm `>=11`.
- Docker Desktop with the `worknest-db` container running.
- `backend/.env` created from `.env.example`.
- Seed accounts created: `npm run db:seed -w backend`.
- `curl.exe` is available on Windows 10/11 by default.

## Setup

```powershell
docker compose up -d --wait
npm install
npm run db:seed -w backend
npm run dev:backend
```

The API listens on `http://localhost:3000`. In a second terminal, set a cookie jar and the seed
credentials:

```powershell
$base = 'http://localhost:3000'
$jar  = Join-Path $env:TEMP 'wn-m10-cookies.txt'
Remove-Item $jar -ErrorAction SilentlyContinue
```

> PowerShell 5.1 strips the double quotes from a JSON string passed directly to `curl.exe`. Pipe the
> body instead: `@{ ... } | ConvertTo-Json -Compress | curl.exe --data-binary '@-'`.

## Test data

| Account or value          | How it is created            | Use                                |
| ------------------------- | ---------------------------- | ---------------------------------- |
| `demo@worknest.local`     | `npm run db:seed -w backend` | Sign-in, cookie and session checks |
| `worknest-demo`           | same seed                    | Password for the account above     |
| `teammate@worknest.local` | same seed                    | Not needed for the API-only cases  |
| `worknest-teammate`       | same seed                    | Password for the teammate account  |

## Cases

UI cases need the Angular app (`npm run dev:frontend`, `http://localhost:4200`). API cases were run
against the development API on 2026-12-11; the evidence is in the log at the end.

| ID     | Area               | Steps                                                                 | Expected result                                                    | Result      |
| ------ | ------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------- |
| QA-001 | Contract metadata  | `GET /api/openapi.json`                                               | `openapi` starts `3.1.`, title is `WorkNest API`, server is `/api` | PASS        |
| QA-002 | Operation coverage | Count operations in the document                                      | Exactly 23 operations                                              | PASS        |
| QA-003 | Security scheme    | Read `components.securitySchemes.sessionCookie`                       | `apiKey` in `cookie`, named `wn_session` for the default config    | PASS        |
| QA-004 | Secret scan        | Search the raw JSON for `passwordHash`, `sessionToken`, `wn_session=` | Zero matches                                                       | PASS        |
| QA-005 | Development UI     | `GET /api/docs/`                                                      | 200, `text/html`                                                   | PASS        |
| QA-006 | Production gate    | Automated `openapi.test.ts` builds a production app                   | `/api/docs/` is 404; `/api/openapi.json` is 200                    | PASS (test) |
| QA-007 | Cache directive    | `GET /api/health`                                                     | `Cache-Control: no-store`                                          | PASS        |
| QA-008 | Security headers   | `GET /api/health`                                                     | `X-Content-Type-Options: nosniff`, no `X-Powered-By`               | PASS        |
| QA-009 | Unauthenticated    | `GET /api/auth/me` with no cookie                                     | 401 `UNAUTHENTICATED` with the standard error shape                | PASS        |
| QA-010 | Session lifecycle  | Login, call `/me`, logout, call `/me` again                           | 200 with cookie, 200, 204, then 401                                | PASS        |
| QA-011 | Uniform failure    | Login with a wrong password                                           | 401 `INVALID_CREDENTIALS`, same message as an unknown email        | PASS        |
| QA-012 | 404 shape          | `GET /api/does-not-exist`                                             | 404 `NOT_FOUND`, echoes the path                                   | PASS        |
| QA-013 | Oversized body     | POST a 200 KB password                                                | 413 `PAYLOAD_TOO_LARGE`, not 500                                   | PASS        |
| QA-014 | Malformed JSON     | POST `{"broken":`                                                     | 400 `INVALID_REQUEST`                                              | PASS        |
| QA-015 | Production config  | Run `env.test.ts`                                                     | http origin and default database are refused in production         | PASS (test) |
| QA-016 | Route titles       | Navigate every page in the browser                                    | Tab title changes to `<Page> · WorkNest`                           | NOT RUN     |
| QA-017 | Live confirmations | Remove a member with a screen reader running                          | Confirmation text is announced politely                            | NOT RUN     |
| QA-018 | Empty states       | View an empty workspace and an empty filtered list                    | Empty message is announced, not only shown                         | NOT RUN     |
| QA-019 | Live task count    | Filter or page the task list                                          | New count is announced as one phrase                               | NOT RUN     |
| QA-020 | Reflow             | 320 px width and 400% zoom                                            | No horizontal scrolling; every control reachable                   | NOT RUN     |
| QA-021 | Keyboard-only      | Sign in and complete one create/archive/delete flow by keyboard only  | All actions reachable with Tab/Enter/Space, focus always visible   | NOT RUN     |
| QA-022 | CSRF (manual)      | POST a state-changing request from a different origin                 | Browser blocks or omits the cookie; request is unauthenticated     | NOT RUN     |

## API checks

Run these with the API on `http://localhost:3000`. Record the date and commit in the evidence log.

### Contract metadata, coverage and secret scan

```powershell
$doc = Invoke-RestMethod "$base/api/openapi.json"
$doc.openapi                      # 3.1.0
$doc.info.title                   # WorkNest API
$doc.servers[0].url               # /api
$doc.components.securitySchemes.sessionCookie | ConvertTo-Json -Compress
# {"type":"apiKey","in":"cookie","name":"wn_session", ...}

$raw = (Invoke-WebRequest "$base/api/openapi.json" -UseBasicParsing).Content
'passwordHash','sessionToken','wn_session=' | ForEach-Object {
  "$_ matches=$([regex]::Matches($raw, [regex]::Escape($_)).Count)"
}
```

Recorded 2026-12-11:

```text
openapi=3.1.0 title=WorkNest API version=0.1.0 server=/api
operationCount=23
{"type":"apiKey","in":"cookie","name":"wn_session","description":"Opaque session token in an HttpOnly cookie. Clients never read it; the browser sends it automatically."}
passwordHash matches=0
sessionToken matches=0
wn_session= matches=0
```

### Development UI and production gate

```powershell
(Invoke-WebRequest "$base/api/docs/" -UseBasicParsing).StatusCode   # 200
npm run test -w backend -- src/openapi/openapi.test.ts              # includes the production 404
```

The production gate cannot be observed from the running development server: the route is registered
at startup from `NODE_ENV`. It is proven by `backend/src/openapi/openapi.test.ts`, which builds a
production app and asserts `GET /api/docs/` is 404 while `/api/openapi.json` stays 200. A manual
production run is `NOT RUN` because there is no production image yet (M11).

### Headers

```powershell
$h = Invoke-WebRequest "$base/api/health" -UseBasicParsing
$h.Headers['Cache-Control']           # no-store
$h.Headers['X-Content-Type-Options']  # nosniff
$h.Headers['X-Powered-By']            # empty
```

Recorded:

```text
cache-control=no-store x-content-type-options=nosniff x-powered-by=
```

### Session lifecycle

```powershell
$login = @{ email = 'demo@worknest.local'; password = 'worknest-demo' } | ConvertTo-Json -Compress
$login | curl.exe -s -i -c $jar -H 'Content-Type: application/json' --data-binary '@-' "$base/api/auth/login"
curl.exe -s -b $jar "$base/api/auth/me"
curl.exe -s -i -b $jar -X POST "$base/api/auth/logout"
curl.exe -s -o NUL -w '%{http_code}' -b $jar "$base/api/auth/me"   # 401
```

Recorded (cookie value redacted here; do not copy a live cookie into a document):

```text
HTTP/1.1 200 OK
Cache-Control: no-store
Set-Cookie: wn_session=<redacted>; Max-Age=604800; Path=/; Expires=Fri, 18 Dec 2026 ...; HttpOnly; SameSite=Lax
{"data":{"user":{"id":"...","email":"demo@worknest.local","displayName":"Demo User",...}}}

# /me with the jar
{"data":{"user":{"id":"...","email":"demo@worknest.local","displayName":"Demo User",...}}}

# logout
HTTP/1.1 204 No Content
Set-Cookie: wn_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax

# /me after logout
401
```

### Error mappings

```powershell
$big = '{"email":"a@example.com","password":"' + ('x' * 200000) + '"}'
Set-Content -Path (Join-Path $env:TEMP 'big.json') -Value $big -NoNewline -Encoding ascii
curl.exe -s -i "$base/api/does-not-exist"
curl.exe -s -i -H 'Content-Type: application/json' --data-binary "@$env:TEMP\big.json" "$base/api/auth/login"
```

Recorded:

```text
HTTP/1.1 404 Not Found
{"error":{"code":"NOT_FOUND","message":"No route matches GET /api/does-not-exist."}}

HTTP/1.1 413 Payload Too Large
Cache-Control: no-store
{"error":{"code":"PAYLOAD_TOO_LARGE","message":"The request body is too large."}}

HTTP/1.1 400 Bad Request
{"error":{"code":"INVALID_REQUEST","message":"The request body could not be parsed."}}
```

## Accessibility checks

These are the `NOT RUN` UI cases above, spelled out so another person can execute them.

1. **Titles (QA-016).** Start at `/login`. After each navigation, read `document.title` or the browser
   tab. Expected: `Sign in · WorkNest`, `Workspaces · WorkNest`, `Workspace · WorkNest`,
   `Project · WorkNest`, `API status · WorkNest`.
2. **Confirmations (QA-017).** With NVDA, JAWS or VoiceOver running, press **Remove** on a member,
   **Archive** on a project, and **Delete** on a task. Expected: the question text is announced
   without moving focus away from the triggering control.
3. **Empty states (QA-018).** Use an account with no workspaces, then search for a string that matches
   nothing. Expected: both messages are announced.
4. **Task count (QA-019).** Change a status filter. Expected: the whole phrase ("3 tasks") is
   announced once, not a diff.
5. **Reflow (QA-020).** Set the window to 320 CSS pixels (or 400% browser zoom). Expected: no
   horizontal page scroll; the member table scrolls inside its own labelled wrapper.
6. **Keyboard (QA-021).** Complete a create → archive → restore → delete flow using only Tab, Shift+Tab,
   Enter and Space. Expected: every control is reachable and the focus ring is visible throughout.

Record what you observed. If a check was not run, leave it `NOT RUN`; do not infer a pass from the CSS.

## Cleanup

- Sign out, or remove the cookie jar: `Remove-Item $jar`.
- The API checks create no data. If you ran the create/edit flows, archive or delete what you made;
  projects are archived rather than deleted.
- Stop the dev servers with `Ctrl+C`. The database volume is unchanged by this guide.

## Known gaps / SKIPs

- **NOT RUN — browser and assistive technology.** QA-016 to QA-022 need a browser, a screen reader,
  zoom and a second origin. None was available in this pass.
- **SKIP — production image check.** There is no production image yet; `/api/docs` absence is proven by
  the automated test, not by a deployed process (M11).
- **SKIP — automated axe/Lighthouse.** No browser automation dependency is approved; adding one is an
  M11 decision.
- **Accepted, not tested here — `TRUST_PROXY` and shared rate limits.** Documented as deferred findings
  F3 and F4 in the security review. No proxy or second instance exists to exercise them.
- **Dependency audit.** `npm audit --omit=dev` reports 3 high findings in the Prisma/`effect` chain;
  they are recorded as F1 and deferred to the M11 image work. Do not run `npm audit fix --force`.

## Evidence log

Commit values are the code commits whose worktree the checks ran against; this guide and the other
M10 documents are merged separately.

| Date       | Commit               | Tester       | Cases run                          | Result      | Notes                                                               |
| ---------- | -------------------- | ------------ | ---------------------------------- | ----------- | ------------------------------------------------------------------- |
| 2026-12-11 | `69b6f38`, `b20a62f` | orchestrator | QA-001 to QA-005, QA-007 to QA-014 | PASS        | API checks run against the local development server; outputs above. |
| 2026-12-11 | `69b6f38`, `b20a62f` | orchestrator | QA-006, QA-015                     | PASS (test) | `openapi.test.ts` and `env.test.ts`; not manually reproduced.       |
| 2026-12-11 | `16a45aa`            | —            | QA-016 to QA-022                   | NOT RUN     | Browser, screen reader, zoom and cross-origin checks not performed. |
