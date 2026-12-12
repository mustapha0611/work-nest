# Phase 2: Request logging and correlation ids

**Status:** validated
**Depends on:** Phase 1 (`TRUST_PROXY` decides whether an incoming id may be trusted)

## Goal

Every API request produces exactly one structured log line, and that line can be matched to the
response and to a later error log through a server-generated `X-Request-Id`. Logged metadata is
redacted recursively, so a future caller passing a token or password into `logger.*` cannot leak it.

## Files

### Create

- `backend/src/lib/request-id.ts` — generate and validate request ids.
- `backend/src/middleware/request-logger.ts` — set the header, start the timer, log on finish.
- `backend/src/lib/request-id.test.ts`
- `backend/src/middleware/request-logger.test.ts`
- `backend/src/lib/logger.redaction.test.ts` (or extend `logger.test.ts`)

### Modify

- `backend/src/app.ts` — request id, then request logger, before routes.
- `backend/src/lib/logger.ts` — recursive redaction in `write`.
- `backend/src/middleware/error-handler.ts` — add `requestId` and `userId` to the 500 log.
- `backend/src/types/express.d.ts` — `requestId?: string`.
- `backend/src/app.test.ts` — header presence, generated id, trusted/untrusted incoming id.

### Do not touch

- Session cookie handling, rate limiter behavior, DTOs or the OpenAPI document.
- nginx `access_log` format beyond the forwarded `X-Request-Id` already added in Phase 1.

## Requirements

- The response always carries `X-Request-Id`, including 404 and 500 responses.
- With no proxy trust, any incoming id is ignored and a new UUID is generated.
- With `TRUST_PROXY` configured, an incoming id is accepted only if it matches
  `^[A-Za-z0-9._-]{8,128}$`; otherwise a new one is generated.
- The request log contains: `requestId`, `method`, path without query string, `status`,
  `durationMs`, `ip`, and `userId` when the request authenticated.
- The log never contains the query string, body, cookie header, authorization header or user email.
- `/api/health` healthcheck traffic is not request-logged (it would fill the log with liveness noise);
  it still receives a request id.
- Redaction replaces values for keys matching `password`, `token`, `cookie`, `authorization`, `secret`
  (case-insensitive), at any depth, without mutating the caller's object.
- A 500 log uses the same `requestId` as the response header.

## Acceptance criteria

- [ ] Every tested response has `X-Request-Id`.
- [ ] Client-supplied ids are ignored without `TRUST_PROXY` and malformed ids are ignored with it.
- [ ] A valid proxied id is reused and appears in the response header.
- [ ] The finish log carries the authenticated user id for a protected route.
- [ ] Redaction tests cover nested objects, arrays and case variants.
- [ ] The 500 error log carries the request id.
- [ ] No test asserts that a secret is logged.

## Validation

```text
npm run typecheck
npm run lint
npm test -w backend
npm run format:check
```

Manual check against the development API:

```text
curl -i http://localhost:3000/api/health        # X-Request-Id present
curl -i -H "X-Request-Id: attacker" ...          # id ignored, server id returned
```

## Notes for the implementer

- Node's `crypto.randomUUID()` is available; do not add `uuid`.
- Use `process.hrtime.bigint()` for duration and round to two decimals.
- `res.on('finish', ...)` runs after `req.user` is set, which is why the finish handler can log it.
- Build the id middleware before the logger, so the logger reads a populated id.
- Redaction must not walk into `Date`, `Buffer` or class instances destructively; keep it to plain
  objects and arrays, with a depth limit.
- `pino` is deliberately not added. Record the trigger that would justify it in `docs/observability.md`.
